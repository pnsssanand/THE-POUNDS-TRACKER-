import type { DayOfWeek, TimeSlot, WeeklyAvailability, WorkSession } from "@/types";
import {
  DAYS_OF_WEEK,
  formatTime12h,
  getUKWeekDays,
  minutesToTime,
  timeToMinutes,
} from "./availabilityService";

export type RoutineBlockType =
  | "sleep"
  | "routine"
  | "gym"
  | "meal"
  | "kitchen"
  | "focus"
  | "focus_relax";

export interface RoutineBlock {
  id: string;
  title: string;
  subtitle: string;
  start: string; // HH:mm
  end: string; // HH:mm
  durationHours: number;
  type: RoutineBlockType;
  isFocus: boolean;
  isMealOrKitchen: boolean;
}

export const DAILY_ROUTINE_PLAN: RoutineBlock[] = [
  {
    id: "sleep",
    title: "Sleep",
    subtitle: "Rest & recovery (11 PM – 6 AM)",
    start: "00:00",
    end: "06:00",
    durationHours: 6,
    type: "sleep",
    isFocus: false,
    isMealOrKitchen: false,
  },
  {
    id: "get-ready",
    title: "Get Ready",
    subtitle: "Morning prep",
    start: "06:00",
    end: "06:30",
    durationHours: 0.5,
    type: "routine",
    isFocus: false,
    isMealOrKitchen: false,
  },
  {
    id: "gym",
    title: "Hit Gym",
    subtitle: "Workout & fitness",
    start: "06:30",
    end: "08:30",
    durationHours: 2,
    type: "gym",
    isFocus: false,
    isMealOrKitchen: false,
  },
  {
    id: "fresh-up",
    title: "Fresh Up",
    subtitle: "Shower & reset",
    start: "08:30",
    end: "09:00",
    durationHours: 0.5,
    type: "routine",
    isFocus: false,
    isMealOrKitchen: false,
  },
  {
    id: "breakfast",
    title: "Breakfast",
    subtitle: "Morning meal",
    start: "09:00",
    end: "10:00",
    durationHours: 1,
    type: "meal",
    isFocus: false,
    isMealOrKitchen: true,
  },
  {
    id: "focus-morning",
    title: "Focus Hours",
    subtitle: "Scheduled tasks & deep work",
    start: "10:00",
    end: "13:00",
    durationHours: 3,
    type: "focus",
    isFocus: true,
    isMealOrKitchen: false,
  },
  {
    id: "kitchen",
    title: "Kitchen Hours",
    subtitle: "Cooking & meal prep",
    start: "13:00",
    end: "15:00",
    durationHours: 2,
    type: "kitchen",
    isFocus: false,
    isMealOrKitchen: true,
  },
  {
    id: "focus-afternoon",
    title: "Focus Hours",
    subtitle: "Primary productive block",
    start: "15:00",
    end: "19:00",
    durationHours: 4,
    type: "focus",
    isFocus: true,
    isMealOrKitchen: false,
  },
  {
    id: "dinner",
    title: "Dinner Hour",
    subtitle: "Evening meal",
    start: "19:00",
    end: "20:00",
    durationHours: 1,
    type: "meal",
    isFocus: false,
    isMealOrKitchen: true,
  },
  {
    id: "focus-evening",
    title: "Focused / Movie Relaxed",
    subtitle: "Light focus or unwind",
    start: "20:00",
    end: "23:00",
    durationHours: 3,
    type: "focus_relax",
    isFocus: true,
    isMealOrKitchen: false,
  },
  {
    id: "sleep-night",
    title: "Sleep",
    subtitle: "Wind down (11 PM – 6 AM)",
    start: "23:00",
    end: "24:00",
    durationHours: 1,
    type: "sleep",
    isFocus: false,
    isMealOrKitchen: false,
  },
];

export const TOTAL_PLANNED_FOCUS_HOURS = 10; // 3h + 4h + 3h

export interface MinuteInterval {
  start: number;
  end: number;
}

export interface EvaluatedSlot {
  start: string;
  end: string;
  hours: number;
  label: string;
}

export interface EvaluatedRoutineBlock extends RoutineBlock {
  affectedHours: number; // Overlapped by shift
  mealRecoveryHours: number; // Deducted from this focus block for post-shift eating/kitchen
  remainingHours: number;
  overlappedSlots: EvaluatedSlot[];
  mealRecoverySlots: EvaluatedSlot[];
  remainingSlots: EvaluatedSlot[];
  status: "clear" | "partial" | "covered";
}

export interface DailyRoutineAnalysis {
  date: string;
  todayShifts: WorkSession[];
  plannedFocusHours: number;
  shiftAffectedFocusHours: number;
  mealRecoveryHours: number;
  affectedFocusHours: number; // Total reduced (shift + meal/kitchen recovery)
  remainingFocusHours: number;
  remainingFocusSlots: EvaluatedSlot[];
  affectedFocusDetails: Array<{
    blockTitle: string;
    originalLabel: string;
    affectedSlots: EvaluatedSlot[];
    mealRecoverySlots: EvaluatedSlot[];
    remainingSlots: EvaluatedSlot[];
    affectedHours: number;
    mealRecoveryHours: number;
  }>;
  affectedMealDetails: Array<{
    blockTitle: string;
    affectedHours: number;
    affectedSlots: EvaluatedSlot[];
  }>;
  blocks: EvaluatedRoutineBlock[];
}

function roundH(v: number): number {
  return Math.round(v * 100) / 100;
}

function endToMinutes(timeStr: string): number {
  if (timeStr === "24:00") return 1440;
  return timeToMinutes(timeStr);
}

function minutesToEndLabel(min: number): string {
  if (min >= 1440) return "12:00 AM";
  return formatTime12h(minutesToTime(min));
}

function toSlot(inv: MinuteInterval): EvaluatedSlot {
  const startStr = minutesToTime(inv.start);
  const endStr = inv.end >= 1440 ? "24:00" : minutesToTime(inv.end);
  const hours = roundH((inv.end - inv.start) / 60);
  return {
    start: startStr,
    end: endStr,
    hours,
    label: `${formatTime12h(startStr)} – ${minutesToEndLabel(inv.end)}`,
  };
}

function mergeIntervals(intervals: MinuteInterval[]): MinuteInterval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: MinuteInterval[] = [{ start: sorted[0]!.start, end: sorted[0]!.end }];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i]!;
    const last = merged[merged.length - 1]!;
    if (cur.start <= last.end) {
      last.end = Math.max(last.end, cur.end);
    } else {
      merged.push({ start: cur.start, end: cur.end });
    }
  }
  return merged;
}

function subtractIntervals(
  base: MinuteInterval,
  subtractions: MinuteInterval[],
): { remaining: MinuteInterval[]; overlapped: MinuteInterval[] } {
  let remaining: MinuteInterval[] = [{ start: base.start, end: base.end }];
  const overlapped: MinuteInterval[] = [];

  for (const sub of subtractions) {
    const ovStart = Math.max(base.start, sub.start);
    const ovEnd = Math.min(base.end, sub.end);
    if (ovStart < ovEnd) {
      overlapped.push({ start: ovStart, end: ovEnd });
    }

    const nextRemaining: MinuteInterval[] = [];
    for (const cur of remaining) {
      if (sub.end <= cur.start || sub.start >= cur.end) {
        nextRemaining.push(cur);
      } else {
        if (sub.start > cur.start) nextRemaining.push({ start: cur.start, end: sub.start });
        if (sub.end < cur.end) nextRemaining.push({ start: sub.end, end: cur.end });
      }
    }
    remaining = nextRemaining;
  }

  return {
    remaining: remaining.filter((i) => i.end > i.start),
    overlapped: mergeIntervals(overlapped.filter((i) => i.end > i.start)),
  };
}

/**
 * Analyzes a day's routine plan against that day's work shifts.
 * If a shift overlaps Breakfast, Kitchen Hours, or Dinner Hour, those affected
 * meal/kitchen minutes are carried over right after the shift ends and deducted
 * from the next available Focus slot(s) so you still have time to cook and eat!
 */
export function analyzeDailyRoutineWithShifts(
  date: string,
  workSessions: WorkSession[],
): DailyRoutineAnalysis {
  const todayShifts = workSessions
    .filter((ws) => ws.workDate === date)
    .sort((a, b) => (a.checkIn || "").localeCompare(b.checkIn || ""));

  const shiftIntervals: MinuteInterval[] = mergeIntervals(
    todayShifts
      .map((ws) => {
        const s = timeToMinutes(ws.checkIn);
        let e = timeToMinutes(ws.checkOut);
        if (e <= s) e = 1440;
        return { start: Math.max(0, s), end: Math.min(1440, e) };
      })
      .filter((inv) => inv.end > inv.start),
  );

  // Pass 1: Subtract raw shift intervals from every block & collect affected meal/kitchen carry-overs
  interface MealCarryOver {
    triggerAfterMinute: number;
    remainingMinutes: number;
  }
  const carryOvers: MealCarryOver[] = [];
  const affectedMealDetails: DailyRoutineAnalysis["affectedMealDetails"] = [];

  const pass1 = DAILY_ROUTINE_PLAN.map((block) => {
    const base: MinuteInterval = {
      start: timeToMinutes(block.start),
      end: endToMinutes(block.end),
    };
    const { remaining, overlapped } = subtractIntervals(base, shiftIntervals);
    const overlappedSlots = overlapped.map(toSlot);
    const affectedHours = roundH(overlappedSlots.reduce((acc, s) => acc + s.hours, 0));

    if (block.isMealOrKitchen && affectedHours > 0) {
      // Carry over right after the shift that overlapped this meal block finishes
      const lastOvEnd = overlapped[overlapped.length - 1]!.end;
      const enclosingShift = shiftIntervals.find(
        (sh) => sh.start < lastOvEnd && sh.end >= lastOvEnd,
      );
      const resumeAt = enclosingShift ? enclosingShift.end : lastOvEnd;
      const affectedMinutes = overlapped.reduce((acc, ov) => acc + (ov.end - ov.start), 0);

      carryOvers.push({
        triggerAfterMinute: resumeAt,
        remainingMinutes: affectedMinutes,
      });

      affectedMealDetails.push({
        blockTitle: block.title,
        affectedHours,
        affectedSlots: overlappedSlots,
      });
    }

    return {
      block,
      base,
      remaining,
      overlapped,
      overlappedSlots,
      affectedHours,
    };
  });

  // Sort carry-overs chronologically by when the shift ends
  carryOvers.sort((a, b) => a.triggerAfterMinute - b.triggerAfterMinute);

  // Pass 2: Deduct carried-over meal/kitchen minutes from the NEXT available Focus slot(s)
  let shiftAffectedFocusHours = 0;
  let totalMealRecoveryHours = 0;
  let remainingFocusHours = 0;
  const remainingFocusSlots: EvaluatedSlot[] = [];
  const affectedFocusDetails: DailyRoutineAnalysis["affectedFocusDetails"] = [];

  const blocks: EvaluatedRoutineBlock[] = pass1.map((p) => {
    let freeIntervals = [...p.remaining];
    const mealRecoveryIntervals: MinuteInterval[] = [];

    if (p.block.isFocus && carryOvers.length > 0) {
      for (const co of carryOvers) {
        if (co.remainingMinutes <= 0) continue;

        const nextFree: MinuteInterval[] = [];
        for (const seg of freeIntervals) {
          if (co.remainingMinutes <= 0 || seg.end <= co.triggerAfterMinute) {
            nextFree.push(seg);
            continue;
          }
          // Segment starts at or after triggerAfterMinute (or straddles it)
          const usableStart = Math.max(seg.start, co.triggerAfterMinute);
          if (usableStart > seg.start) {
            nextFree.push({ start: seg.start, end: usableStart });
          }
          const availableLen = seg.end - usableStart;
          const take = Math.min(availableLen, co.remainingMinutes);
          mealRecoveryIntervals.push({ start: usableStart, end: usableStart + take });
          co.remainingMinutes -= take;
          if (usableStart + take < seg.end) {
            nextFree.push({ start: usableStart + take, end: seg.end });
          }
        }
        freeIntervals = nextFree;
      }
    }

    const remainingSlots = freeIntervals.map(toSlot);
    const mealRecoverySlots = mergeIntervals(mealRecoveryIntervals).map(toSlot);
    const mealRecoveryHours = roundH(mealRecoverySlots.reduce((acc, s) => acc + s.hours, 0));
    const remainingHours = roundH(remainingSlots.reduce((acc, s) => acc + s.hours, 0));
    const totalReduced = roundH(p.affectedHours + mealRecoveryHours);

    let status: EvaluatedRoutineBlock["status"] = "clear";
    if (totalReduced > 0) {
      status = remainingHours <= 0 ? "covered" : "partial";
    }

    if (p.block.isFocus) {
      shiftAffectedFocusHours += p.affectedHours;
      totalMealRecoveryHours += mealRecoveryHours;
      remainingFocusHours += remainingHours;
      remainingFocusSlots.push(...remainingSlots);
      if (totalReduced > 0) {
        affectedFocusDetails.push({
          blockTitle: p.block.title,
          originalLabel: `${formatTime12h(p.block.start)} – ${minutesToEndLabel(p.base.end)}`,
          affectedSlots: p.overlappedSlots,
          mealRecoverySlots,
          remainingSlots,
          affectedHours: p.affectedHours,
          mealRecoveryHours,
        });
      }
    }

    return {
      ...p.block,
      affectedHours: p.affectedHours,
      mealRecoveryHours,
      remainingHours,
      overlappedSlots: p.overlappedSlots,
      mealRecoverySlots,
      remainingSlots,
      status,
    };
  });

  return {
    date,
    todayShifts,
    plannedFocusHours: TOTAL_PLANNED_FOCUS_HOURS,
    shiftAffectedFocusHours: roundH(shiftAffectedFocusHours),
    mealRecoveryHours: roundH(totalMealRecoveryHours),
    affectedFocusHours: roundH(shiftAffectedFocusHours + totalMealRecoveryHours),
    remainingFocusHours: roundH(remainingFocusHours),
    remainingFocusSlots,
    affectedFocusDetails,
    affectedMealDetails,
    blocks,
  };
}

/**
 * Derives WeeklyAvailability (Mon–Sun) live from Work section shifts,
 * automatically subtracting shift overlaps AND post-shift meal/kitchen recovery time.
 */
export function deriveWeeklyAvailabilityFromShifts(
  workSessions: WorkSession[],
  referenceDateStr?: string,
): WeeklyAvailability {
  const week = getUKWeekDays(referenceDateStr);
  const result = {} as WeeklyAvailability;

  for (let i = 0; i < DAYS_OF_WEEK.length; i++) {
    const dayName = DAYS_OF_WEEK[i] as DayOfWeek;
    const dayInfo = week.days.find((d) => d.dayName === dayName);
    if (!dayInfo) {
      result[dayName] = [];
      continue;
    }
    const analysis = analyzeDailyRoutineWithShifts(dayInfo.dateStr, workSessions);
    const slots: TimeSlot[] = analysis.remainingFocusSlots.map((slot, idx) => ({
      id: `${dayName.toLowerCase()}-focus-${idx}`,
      start: slot.start,
      end: slot.end === "24:00" ? "23:59" : slot.end,
    }));
    result[dayName] = slots;
  }

  return result;
}
