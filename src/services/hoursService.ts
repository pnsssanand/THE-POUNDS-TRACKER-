import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import { getDb } from "./firebase";
import type { DailyHourLog, TodoTask, WorkSession } from "@/types";
import { calculateSlotHours, getGMTDateParts, getUKWeekDays, timeToMinutes } from "./availabilityService";
import { analyzeDailyRoutineWithShifts } from "./dailyRoutineService";

const COLLECTION = "dailyHours";
export const DEFAULT_SLEEP_HOURS_PER_DAY = 7;
export const DEFAULT_HOURS_START_DATE = "2026-12-25";

export function subscribeHoursStartDate(
  uid: string,
  onData: (startDate: string) => void,
  onError: (error: unknown) => void,
): () => void {
  const ref = doc(getDb(), "users", uid, "settings", "hoursTracking");
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_HOURS_START_DATE);
        return;
      }
      const raw = snap.data();
      const val = typeof raw?.["startDate"] === "string" ? raw["startDate"] : DEFAULT_HOURS_START_DATE;
      onData(/^\d{4}-\d{2}-\d{2}$/.test(val) ? val : DEFAULT_HOURS_START_DATE);
    },
    onError,
  );
}

export async function saveHoursStartDate(uid: string, startDate: string): Promise<void> {
  await setDoc(
    doc(getDb(), "users", uid, "settings", "hoursTracking"),
    { startDate, updatedAt: serverTimestamp() },
    { merge: true },
  );
}

export function subscribeDailyHours(
  uid: string,
  onData: (rows: DailyHourLog[]) => void,
  onError: (error: unknown) => void,
): () => void {
  const ref = collection(getDb(), "users", uid, COLLECTION);
  return onSnapshot(
    ref,
    (snap) => {
      const rows = snap.docs.map((d) => {
        const data = d.data() as Partial<DailyHourLog>;
        return {
          id: d.id,
          date: data.date || d.id,
          sleptHours: typeof data.sleptHours === "number" ? data.sleptHours : undefined,
          kitchenHours: typeof data.kitchenHours === "number" ? data.kitchenHours : undefined,
          gymHours: typeof data.gymHours === "number" ? data.gymHours : undefined,
          wastedHours: typeof data.wastedHours === "number" ? data.wastedHours : undefined,
          notes: data.notes,
        } as DailyHourLog;
      });
      onData(rows);
    },
    onError,
  );
}

export async function saveDailyHourLog(
  uid: string,
  date: string,
  input: {
    sleptHours?: number;
    kitchenHours?: number;
    gymHours?: number;
    wastedHours?: number | null;
    notes?: string;
  },
): Promise<void> {
  const ref = doc(getDb(), "users", uid, COLLECTION, date);
  const payload: Record<string, unknown> = {
    date,
    updatedAt: serverTimestamp(),
  };
  if (input.sleptHours !== undefined && Number.isFinite(input.sleptHours)) {
    payload["sleptHours"] = Math.max(0, Math.min(24, Math.round(input.sleptHours * 100) / 100));
  }
  if (input.kitchenHours !== undefined && Number.isFinite(input.kitchenHours)) {
    payload["kitchenHours"] = Math.max(0, Math.min(24, Math.round(input.kitchenHours * 100) / 100));
  }
  if (input.gymHours !== undefined && Number.isFinite(input.gymHours)) {
    payload["gymHours"] = Math.max(0, Math.min(24, Math.round(input.gymHours * 100) / 100));
  }
  if (input.wastedHours === null) {
    payload["wastedHours"] = deleteField();
  } else if (input.wastedHours !== undefined && Number.isFinite(input.wastedHours)) {
    payload["wastedHours"] = Math.max(0, Math.min(24, Math.round(input.wastedHours * 100) / 100));
  }
  if (input.notes !== undefined) {
    payload["notes"] = input.notes.trim() || null;
  }
  await setDoc(ref, payload, { merge: true });
}

export type HoursReportPeriod = "day" | "week" | "month" | "untilNow";

export interface DailyHoursBreakdownRow {
  date: string;
  sleptHours: number;
  hasCustomSleep: boolean;
  kitchenHours: number;
  gymHours: number;
  valuableHours: number;
  completedTaskCount: number;
  workHours: number;
  workSessionCount: number;
  wastedHours: number;
  hasCustomWasted: boolean;
  untrackedHours: number;
  totalTrackedHours: number;
}

export interface HoursReportSummary {
  period: HoursReportPeriod;
  startDate: string;
  endDate: string;
  dayCount: number;
  sleptHours: number;
  kitchenHours: number;
  gymHours: number;
  valuableHours: number;
  workHours: number;
  wastedHours: number;
  pendingUntrackedHours: number;
  totalTrackedHours: number;
  completedTaskCount: number;
  workSessionCount: number;
  dailyRows: DailyHoursBreakdownRow[];
}

function roundHours(val: number): number {
  return Math.round(val * 100) / 100;
}

function addDaysISO(dateISO: string, delta: number): string {
  const [y = 1970, m = 1, d = 1] = dateISO.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + delta);
  const ry = dt.getUTCFullYear();
  const rm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const rd = String(dt.getUTCDate()).padStart(2, "0");
  return `${ry}-${rm}-${rd}`;
}

function enumerateDatesInclusive(startISO: string, endISO: string): string[] {
  if (!startISO || !endISO || startISO > endISO) return [];
  const dates: string[] = [];
  let cur = startISO;
  let guard = 0;
  while (cur <= endISO && guard < 3660) {
    dates.push(cur);
    cur = addDaysISO(cur, 1);
    guard++;
  }
  return dates;
}

function getCompletedTaskDate(task: TodoTask): string {
  if (task.completedAt) {
    return task.completedAt.slice(0, 10);
  }
  return task.dueDate;
}

function getCompletedTaskHours(task: TodoTask): number {
  if (task.actualHours !== undefined && task.actualHours > 0) {
    return task.actualHours;
  }
  if (task.startTime && task.endTime) {
    const slotH = calculateSlotHours(task.startTime, task.endTime);
    if (slotH > 0) return slotH;
  }
  return 1;
}

export function getMonthRange(monthStr: string): { start: string; end: string } {
  const [y = 2026, m = 1] = monthStr.split("-").map(Number);
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}

export function shiftMonthStr(monthStr: string, delta: number): string {
  const [y = 2026, m = 1] = monthStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function findEarliestTrackedDate(
  dailyLogs: DailyHourLog[],
  tasks: TodoTask[],
  workSessions: WorkSession[],
  fallbackDate: string,
  userCreatedAt?: string | undefined,
): string {
  const candidates: string[] = [];

  for (const log of dailyLogs) {
    if (log.date && log.date <= fallbackDate) candidates.push(log.date);
  }
  for (const ws of workSessions) {
    if (ws.workDate && ws.workDate <= fallbackDate) candidates.push(ws.workDate);
  }
  for (const t of tasks) {
    if (t.status === "completed") {
      const d = getCompletedTaskDate(t);
      if (d && d <= fallbackDate) candidates.push(d);
    }
  }
  if (userCreatedAt) {
    const createdDate = userCreatedAt.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(createdDate) && createdDate <= fallbackDate) {
      candidates.push(createdDate);
    }
  }

  if (candidates.length === 0) return fallbackDate;
  return candidates.reduce((min, d) => (d < min ? d : min), candidates[0]!);
}

export function buildHoursReport(params: {
  period: HoursReportPeriod;
  selectedDate: string; // YYYY-MM-DD for day/week
  selectedMonth: string; // YYYY-MM for month
  dailyLogs: DailyHourLog[];
  tasks: TodoTask[];
  workSessions: WorkSession[];
  trackingStartDate?: string | undefined;
  userCreatedAt?: string | undefined;
}): HoursReportSummary {
  const {
    period,
    selectedDate,
    selectedMonth,
    dailyLogs,
    tasks,
    workSessions,
    trackingStartDate = DEFAULT_HOURS_START_DATE,
  } = params;

  const { dateISO: todayGMT, minutesFromMidnight: nowMinutes } = getGMTDateParts(new Date());
  const effectiveFloor = trackingStartDate || DEFAULT_HOURS_START_DATE;

  let startDate = todayGMT;
  let endDate = todayGMT;

  if (period === "day") {
    startDate = selectedDate;
    endDate = selectedDate;
  } else if (period === "week") {
    const week = getUKWeekDays(selectedDate);
    startDate = week.startOfWeekISO < effectiveFloor ? effectiveFloor : week.startOfWeekISO;
    // Cap at today if viewing the current (or future) week so future days don't inflate default sleep
    endDate = week.endOfWeekISO > todayGMT ? todayGMT : week.endOfWeekISO;
    if (endDate < startDate) {
      endDate = "";
    }
  } else if (period === "month") {
    const { start, end } = getMonthRange(selectedMonth);
    startDate = start < effectiveFloor ? effectiveFloor : start;
    endDate = end > todayGMT ? todayGMT : end;
    if (endDate < startDate) {
      endDate = "";
    }
  } else {
    // untilNow: count strictly from trackingStartDate (default 25/12/2026) up to today
    startDate = effectiveFloor;
    endDate = todayGMT;
    if (endDate < startDate) {
      endDate = "";
    }
  }

  const dates = endDate ? enumerateDatesInclusive(startDate, endDate) : [];

  const logByDate = new Map<string, DailyHourLog>();
  for (const log of dailyLogs) {
    logByDate.set(log.date, log);
  }

  const valuableByDate = new Map<string, { hours: number; count: number }>();
  for (const t of tasks) {
    if (t.status !== "completed") continue;
    const d = getCompletedTaskDate(t);
    if (!d) continue;
    const prev = valuableByDate.get(d) || { hours: 0, count: 0 };
    valuableByDate.set(d, {
      hours: prev.hours + getCompletedTaskHours(t),
      count: prev.count + 1,
    });
  }

  const workByDate = new Map<string, { hours: number; count: number }>();
  for (const ws of workSessions) {
    const d = ws.workDate;
    if (!d) continue;
    const prev = workByDate.get(d) || { hours: 0, count: 0 };
    workByDate.set(d, {
      hours: prev.hours + (Number(ws.workedHours) || 0),
      count: prev.count + 1,
    });
  }

  let totalSlept = 0;
  let totalKitchen = 0;
  let totalGym = 0;
  let totalValuable = 0;
  let totalWork = 0;
  let totalWasted = 0;
  let totalPendingUntracked = 0;
  let totalCompletedTasks = 0;
  let totalWorkSessions = 0;

  const dailyRows: DailyHoursBreakdownRow[] = dates.map((date) => {
    const log = logByDate.get(date);
    const hasCustomSleep = log?.sleptHours !== undefined;
    const sleptHours = roundHours(hasCustomSleep ? log!.sleptHours! : DEFAULT_SLEEP_HOURS_PER_DAY);
    const kitchenHours = roundHours(log?.kitchenHours ?? 0);
    const gymHours = roundHours(log?.gymHours ?? 0);
    const valInfo = valuableByDate.get(date) || { hours: 0, count: 0 };
    const workInfo = workByDate.get(date) || { hours: 0, count: 0 };
    const valuableHours = roundHours(valInfo.hours);
    const workHours = roundHours(workInfo.hours);
    const totalTrackedHours = roundHours(sleptHours + kitchenHours + gymHours + valuableHours + workHours);
    const untrackedHours = roundHours(Math.max(0, 24 - totalTrackedHours));

    // Calculate wasted hours from elapsed/gone Focus Hours (derived from daily routine minus shifts & meal recovery)
    const routineAnalysis = analyzeDailyRoutineWithShifts(date, workSessions);
    let elapsedFocusHours = 0;
    if (date < todayGMT) {
      elapsedFocusHours = routineAnalysis.remainingFocusHours;
    } else if (date === todayGMT) {
      for (const slot of routineAnalysis.remainingFocusSlots) {
        const s = timeToMinutes(slot.start);
        const e = slot.end === "24:00" ? 1440 : timeToMinutes(slot.end);
        if (nowMinutes >= e) {
          elapsedFocusHours += (e - s) / 60;
        } else if (nowMinutes > s) {
          elapsedFocusHours += (nowMinutes - s) / 60;
        }
      }
      elapsedFocusHours = roundHours(elapsedFocusHours);
    }

    const autoWastedHours = roundHours(Math.max(0, elapsedFocusHours - valuableHours));
    const remainingUpcomingFocus = roundHours(
      Math.max(0, routineAnalysis.remainingFocusHours - elapsedFocusHours),
    );

    const hasCustomWasted = log?.wastedHours !== undefined;
    const wastedHours = hasCustomWasted ? roundHours(log!.wastedHours!) : autoWastedHours;
    const pendingUntrackedHours =
      !hasCustomWasted && date === todayGMT ? remainingUpcomingFocus : 0;

    totalSlept += sleptHours;
    totalKitchen += kitchenHours;
    totalGym += gymHours;
    totalValuable += valuableHours;
    totalWork += workHours;
    totalWasted += wastedHours;
    totalPendingUntracked += pendingUntrackedHours;
    totalCompletedTasks += valInfo.count;
    totalWorkSessions += workInfo.count;

    return {
      date,
      sleptHours,
      hasCustomSleep,
      kitchenHours,
      gymHours,
      valuableHours,
      completedTaskCount: valInfo.count,
      workHours,
      workSessionCount: workInfo.count,
      wastedHours,
      hasCustomWasted,
      untrackedHours,
      totalTrackedHours,
    };
  });

  // Sort newest first for table readability
  dailyRows.reverse();

  return {
    period,
    startDate,
    endDate: endDate || startDate,
    dayCount: dates.length,
    sleptHours: roundHours(totalSlept),
    kitchenHours: roundHours(totalKitchen),
    gymHours: roundHours(totalGym),
    valuableHours: roundHours(totalValuable),
    workHours: roundHours(totalWork),
    wastedHours: roundHours(totalWasted),
    pendingUntrackedHours: roundHours(totalPendingUntracked),
    totalTrackedHours: roundHours(totalSlept + totalKitchen + totalGym + totalValuable + totalWork),
    completedTaskCount: totalCompletedTasks,
    workSessionCount: totalWorkSessions,
    dailyRows,
  };
}
