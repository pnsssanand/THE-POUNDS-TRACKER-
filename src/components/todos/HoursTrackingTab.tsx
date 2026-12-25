import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import {
  Moon,
  ChefHat,
  Sparkles,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Clock,
  Save,
  Edit2,
  CheckCircle2,
  Dumbbell,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import type { DailyHourLog, TodoTask, WorkSession } from "@/types";
import {
  buildHoursReport,
  DEFAULT_HOURS_START_DATE,
  DEFAULT_SLEEP_HOURS_PER_DAY,
  saveDailyHourLog,
  saveHoursStartDate,
  shiftMonthStr,
  subscribeDailyHours,
  subscribeHoursStartDate,
  type DailyHoursBreakdownRow,
  type HoursReportPeriod,
} from "@/services/hoursService";
import { subscribeWorkSessions } from "@/services/workService";
import {
  getGMTDateParts,
  getUKWeekDays,
  shiftWeekDate,
} from "@/services/availabilityService";
import { formatDateUK, formatHours } from "@/lib/format";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

interface HoursTrackingTabProps {
  uid: string | undefined;
  tasks: TodoTask[];
  userCreatedAt?: string | undefined;
}

function addDays(dateISO: string, delta: number): string {
  const [y = 1970, m = 1, d = 1] = dateISO.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
    dt.getUTCDate(),
  ).padStart(2, "0")}`;
}

function formatMonthLabel(monthStr: string): string {
  const [y = 2026, m = 1] = monthStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "GMT",
    month: "long",
    year: "numeric",
  }).format(dt);
}

function formatShortDate(dateISO: string): string {
  const [y = 2026, m = 1, d = 1] = dateISO.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "GMT",
    day: "numeric",
    month: "short",
  }).format(dt);
}

export function HoursTrackingTab({ uid, tasks, userCreatedAt }: HoursTrackingTabProps) {
  const todayGMT = useMemo(() => getGMTDateParts(new Date()).dateISO, []);
  const currentMonthGMT = useMemo(() => todayGMT.slice(0, 7), [todayGMT]);

  const [dailyLogs, setDailyLogs] = useState<DailyHourLog[]>([]);
  const [workSessions, setWorkSessions] = useState<WorkSession[]>([]);
  const [trackingStartDate, setTrackingStartDate] = useState<string>(DEFAULT_HOURS_START_DATE);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [loadingWork, setLoadingWork] = useState(true);

  const [period, setPeriod] = useState<HoursReportPeriod>("day");
  const [selectedDate, setSelectedDate] = useState<string>(todayGMT);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthGMT);
  const [clockTick, setClockTick] = useState<number>(0);

  // Re-evaluate elapsed focus wasted hours every minute
  useEffect(() => {
    const id = setInterval(() => setClockTick((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, []);

  // Quick-log state
  const [logDate, setLogDate] = useState<string>(todayGMT);
  const [sleptInput, setSleptInput] = useState<string>(String(DEFAULT_SLEEP_HOURS_PER_DAY));
  const [kitchenInput, setKitchenInput] = useState<string>("0");
  const [gymInput, setGymInput] = useState<string>("0");
  const [wastedInput, setWastedInput] = useState<string>("");
  const [isSavingLog, setIsSavingLog] = useState(false);

  // Row edit dialog state
  const [editingRow, setEditingRow] = useState<DailyHoursBreakdownRow | null>(null);
  const [editSleep, setEditSleep] = useState<string>("7");
  const [editKitchen, setEditKitchen] = useState<string>("0");
  const [editGym, setEditGym] = useState<string>("0");
  const [editWasted, setEditWasted] = useState<string>("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  useEffect(() => {
    if (!uid) return;
    setLoadingLogs(true);
    setLoadingWork(true);

    const unsubHours = subscribeDailyHours(
      uid,
      (rows) => {
        setDailyLogs(rows);
        setLoadingLogs(false);
      },
      (err) => {
        console.error("Failed to load daily hours:", err);
        setLoadingLogs(false);
      },
    );

    const unsubWork = subscribeWorkSessions(
      uid,
      (rows) => {
        setWorkSessions(rows);
        setLoadingWork(false);
      },
      (err) => {
        console.error("Failed to load work sessions:", err);
        setLoadingWork(false);
      },
    );

    const unsubStartDate = subscribeHoursStartDate(
      uid,
      (start) => setTrackingStartDate(start),
      (err) => console.error("Failed to load hours start date:", err),
    );

    return () => {
      unsubHours();
      unsubWork();
      unsubStartDate();
    };
  }, [uid]);

  // Keep quick-log date synced when user navigates Day mode
  useEffect(() => {
    if (period === "day") {
      setLogDate(selectedDate);
    }
  }, [period, selectedDate]);

  // Populate quick-log inputs whenever logDate or dailyLogs changes
  useEffect(() => {
    const existing = dailyLogs.find((l) => l.date === logDate);
    setSleptInput(
      existing?.sleptHours !== undefined
        ? String(existing.sleptHours)
        : String(DEFAULT_SLEEP_HOURS_PER_DAY),
    );
    setKitchenInput(
      existing?.kitchenHours !== undefined ? String(existing.kitchenHours) : "0",
    );
    setGymInput(
      existing?.gymHours !== undefined ? String(existing.gymHours) : "0",
    );
    setWastedInput(
      existing?.wastedHours !== undefined ? String(existing.wastedHours) : "",
    );
  }, [logDate, dailyLogs]);

  const report = useMemo(
    () =>
      buildHoursReport({
        period,
        selectedDate,
        selectedMonth,
        dailyLogs,
        tasks,
        workSessions,
        trackingStartDate,
        userCreatedAt,
      }),
    [period, selectedDate, selectedMonth, dailyLogs, tasks, workSessions, trackingStartDate, userCreatedAt, clockTick],
  );

  const periodLabel = useMemo(() => {
    if (period === "day") {
      return selectedDate === todayGMT
        ? `Today (${formatDateUK(selectedDate)})`
        : formatDateUK(selectedDate);
    }
    if (period === "week") {
      const week = getUKWeekDays(selectedDate);
      return `${week.days[0]?.formattedDate ?? formatDateUK(week.startOfWeekISO)} – ${
        week.days[6]?.formattedDate ?? formatDateUK(week.endOfWeekISO)
      }`;
    }
    if (period === "month") {
      return formatMonthLabel(selectedMonth);
    }
    return `${formatDateUK(report.startDate)} – ${formatDateUK(report.endDate)} (${report.dayCount} ${
      report.dayCount === 1 ? "day" : "days"
    })`;
  }, [period, selectedDate, selectedMonth, todayGMT, report.startDate, report.endDate, report.dayCount]);

  const handleNavigate = (dir: -1 | 1) => {
    if (period === "day") {
      setSelectedDate((d) => addDays(d, dir));
    } else if (period === "week") {
      setSelectedDate((d) => shiftWeekDate(d, dir));
    } else if (period === "month") {
      setSelectedMonth((m) => shiftMonthStr(m, dir));
    }
  };

  const handleResetToCurrent = () => {
    setSelectedDate(todayGMT);
    setSelectedMonth(currentMonthGMT);
  };

  const handleSaveQuickLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    const slept = parseFloat(sleptInput);
    const kitchen = parseFloat(kitchenInput);
    const gym = parseFloat(gymInput);
    const hasWastedOverride = wastedInput.trim() !== "";
    const wasted = hasWastedOverride ? parseFloat(wastedInput) : null;
    if (isNaN(slept) || slept < 0 || slept > 24) {
      toast.error("Slept hours must be between 0 and 24");
      return;
    }
    if (isNaN(kitchen) || kitchen < 0 || kitchen > 24) {
      toast.error("Kitchen hours must be between 0 and 24");
      return;
    }
    if (isNaN(gym) || gym < 0 || gym > 24) {
      toast.error("Gym hours must be between 0 and 24");
      return;
    }
    if (wasted !== null && (isNaN(wasted) || wasted < 0 || wasted > 24)) {
      toast.error("Wasted hours must be between 0 and 24");
      return;
    }
    setIsSavingLog(true);
    try {
      await saveDailyHourLog(uid, logDate, {
        sleptHours: slept,
        kitchenHours: kitchen,
        gymHours: gym,
        wastedHours: wasted,
      });
      toast.success(`Saved hours for ${formatDateUK(logDate)}`);
    } catch (err) {
      console.error("Failed to save daily hours:", err);
      toast.error("Failed to save hours");
    } finally {
      setIsSavingLog(false);
    }
  };

  const handleResetCountFromToday = async () => {
    if (!uid) return;
    try {
      await saveHoursStartDate(uid, todayGMT);
      setSelectedDate(todayGMT);
      setSelectedMonth(currentMonthGMT);
      toast.success(`Reset counter to start from today (${formatDateUK(todayGMT)})`);
    } catch (err) {
      console.error("Failed to reset start date:", err);
      toast.error("Failed to reset start date");
    }
  };

  const handleOpenEditRow = (row: DailyHoursBreakdownRow) => {
    setEditingRow(row);
    setEditSleep(String(row.sleptHours));
    setEditKitchen(String(row.kitchenHours));
    setEditGym(String(row.gymHours));
    setEditWasted(row.hasCustomWasted ? String(row.wastedHours) : "");
  };

  const handleSaveEditRow = async () => {
    if (!uid || !editingRow) return;
    const slept = parseFloat(editSleep);
    const kitchen = parseFloat(editKitchen);
    const gym = parseFloat(editGym);
    const hasWastedOverride = editWasted.trim() !== "";
    const wasted = hasWastedOverride ? parseFloat(editWasted) : null;
    if (isNaN(slept) || slept < 0 || slept > 24) {
      toast.error("Slept hours must be between 0 and 24");
      return;
    }
    if (isNaN(kitchen) || kitchen < 0 || kitchen > 24) {
      toast.error("Kitchen hours must be between 0 and 24");
      return;
    }
    if (isNaN(gym) || gym < 0 || gym > 24) {
      toast.error("Gym hours must be between 0 and 24");
      return;
    }
    if (wasted !== null && (isNaN(wasted) || wasted < 0 || wasted > 24)) {
      toast.error("Wasted hours must be between 0 and 24");
      return;
    }
    setIsSavingEdit(true);
    try {
      await saveDailyHourLog(uid, editingRow.date, {
        sleptHours: slept,
        kitchenHours: kitchen,
        gymHours: gym,
        wastedHours: wasted,
      });
      toast.success(`Updated hours for ${formatDateUK(editingRow.date)}`);
      setEditingRow(null);
    } catch (err) {
      console.error("Failed to update daily hours:", err);
      toast.error("Failed to update hours");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const chartData = useMemo(() => {
    // Chronological order for chart, cap at last 31 days for Until Now so chart remains readable
    const chronological = [...report.dailyRows].reverse();
    const sliced = chronological.length > 31 ? chronological.slice(-31) : chronological;
    return sliced.map((r) => ({
      dateLabel: formatShortDate(r.date),
      Slept: r.sleptHours,
      Kitchen: r.kitchenHours,
      Gym: r.gymHours,
      Valuable: r.valuableHours,
      Work: r.workHours,
      Wasted: r.wastedHours,
    }));
  }, [report.dailyRows]);

  // Day-mode details: completed tasks & work sessions on selectedDate
  const dayCompletedTasks = useMemo(() => {
    if (period !== "day") return [];
    return tasks.filter((t) => {
      if (t.status !== "completed") return false;
      const d = t.completedAt ? t.completedAt.slice(0, 10) : t.dueDate;
      return d === selectedDate;
    });
  }, [period, tasks, selectedDate]);

  const dayWorkSessions = useMemo(() => {
    if (period !== "day") return [];
    return workSessions.filter((ws) => ws.workDate === selectedDate);
  }, [period, workSessions, selectedDate]);

  const totalCapacityHours = report.dayCount * 24;
  const accountedPct =
    totalCapacityHours > 0
      ? Math.min(100, Math.round((report.totalTrackedHours / totalCapacityHours) * 100))
      : 0;

  const avgSleep = report.dayCount > 0 ? Math.round((report.sleptHours / report.dayCount) * 10) / 10 : 7;
  const avgKitchen =
    report.dayCount > 0 ? Math.round((report.kitchenHours / report.dayCount) * 10) / 10 : 0;
  const avgGym =
    report.dayCount > 0 ? Math.round((report.gymHours / report.dayCount) * 10) / 10 : 0;
  const avgWasted =
    report.dayCount > 0 ? Math.round((report.wastedHours / report.dayCount) * 10) / 10 : 0;

  const isLoading = loadingLogs || loadingWork;

  return (
    <div className="space-y-6">
      {/* Period Selector & Navigation Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "day", label: "Day" },
              { id: "week", label: "Week" },
              { id: "month", label: "Month" },
              { id: "untilNow", label: "Until Now" },
            ] as const
          ).map((item) => (
            <Button
              key={item.id}
              type="button"
              size="sm"
              variant={period === item.id ? "default" : "outline"}
              onClick={() => setPeriod(item.id)}
              className={cn(
                "h-9 px-3.5 text-xs font-semibold",
                period === item.id &&
                  "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600",
              )}
            >
              {item.label}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {period !== "untilNow" && (
            <>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-8 w-8"
                onClick={() => handleNavigate(-1)}
                title="Previous"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              {period === "day" && (
                <Input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                  className="h-8 w-36 text-xs bg-white dark:bg-zinc-900"
                />
              )}
              {period === "month" && (
                <Input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                  className="h-8 w-36 text-xs bg-white dark:bg-zinc-900"
                />
              )}
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-8 w-8"
                onClick={() => handleNavigate(1)}
                title="Next"
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 px-2.5 text-xs"
                onClick={handleResetToCurrent}
              >
                Current
              </Button>
            </>
          )}
          <Badge variant="secondary" className="h-8 px-3 text-xs font-medium gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-emerald-600" />
            {periodLabel}
          </Badge>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleResetCountFromToday}
            disabled={!uid}
            className="h-8 px-2.5 text-xs gap-1"
            title={`Counting from ${formatDateUK(trackingStartDate)}. Click to reset to today.`}
          >
            <RotateCcw className="w-3 h-3" />
            From {formatDateUK(trackingStartDate)}
          </Button>
        </div>
      </div>

      {/* 6 Category Summary KPI Cards (Bigger & Prominent) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* 1. Slept Hours */}
        <Card className="border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-br from-indigo-50/60 to-white dark:from-indigo-950/20 dark:to-zinc-950">
          <CardContent className="p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                Slept Hours
              </span>
              <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                <Moon className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-zinc-900 dark:text-zinc-100">
              {isLoading ? "…" : formatHours(report.sleptHours)}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Default {DEFAULT_SLEEP_HOURS_PER_DAY}h/day • Avg {avgSleep}h/day
            </p>
          </CardContent>
        </Card>

        {/* 2. Kitchen Hours */}
        <Card className="border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-br from-amber-50/60 to-white dark:from-amber-950/20 dark:to-zinc-950">
          <CardContent className="p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                Kitchen Hours
              </span>
              <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <ChefHat className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-zinc-900 dark:text-zinc-100">
              {isLoading ? "…" : formatHours(report.kitchenHours)}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Logged daily • Avg {avgKitchen}h/day
            </p>
          </CardContent>
        </Card>

        {/* 3. Valuable Hours (Completed Tasks) */}
        <Card className="border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50/60 to-white dark:from-emerald-950/20 dark:to-zinc-950">
          <CardContent className="p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                Valuable Hours
              </span>
              <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-zinc-900 dark:text-zinc-100">
              {isLoading ? "…" : formatHours(report.valuableHours)}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              From {report.completedTaskCount} completed{" "}
              {report.completedTaskCount === 1 ? "task" : "tasks"}
            </p>
          </CardContent>
        </Card>

        {/* 4. Work Hours (From Work Section) */}
        <Card className="border-blue-200/80 dark:border-blue-900/60 bg-gradient-to-br from-blue-50/60 to-white dark:from-blue-950/20 dark:to-zinc-950">
          <CardContent className="p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                Work Hours
              </span>
              <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-blue-600 dark:text-blue-400">
                <Briefcase className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-zinc-900 dark:text-zinc-100">
              {isLoading ? "…" : formatHours(report.workHours)}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Synced from Work ({report.workSessionCount}{" "}
              {report.workSessionCount === 1 ? "session" : "sessions"})
            </p>
          </CardContent>
        </Card>

        {/* 5. Gym Hours */}
        <Card className="border-rose-200/80 dark:border-rose-900/60 bg-gradient-to-br from-rose-50/60 to-white dark:from-rose-950/20 dark:to-zinc-950">
          <CardContent className="p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                Gym Hours
              </span>
              <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-950 flex items-center justify-center text-rose-600 dark:text-rose-400">
                <Dumbbell className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-zinc-900 dark:text-zinc-100">
              {isLoading ? "…" : formatHours(report.gymHours)}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Logged daily • Avg {avgGym}h/day
            </p>
          </CardContent>
        </Card>

        {/* 6. Wasted Hours */}
        <Card className="border-red-200/80 dark:border-red-900/60 bg-gradient-to-br from-red-50/60 to-white dark:from-red-950/20 dark:to-zinc-950">
          <CardContent className="p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-red-700 dark:text-red-300">
                Wasted Hours
              </span>
              <div className="w-8 h-8 rounded-lg bg-red-100 dark:bg-red-950 flex items-center justify-center text-red-600 dark:text-red-400">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-extrabold text-red-600 dark:text-red-400">
              {isLoading ? "…" : formatHours(report.wastedHours)}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {report.pendingUntrackedHours > 0
                ? `Avg ${avgWasted}h/day • ${formatHours(report.pendingUntrackedHours)} focus left today`
                : `Avg ${avgWasted}h/day • Elapsed focus − valuable`}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Log / Edit Slept, Kitchen, Gym & Wasted Hours */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-600" />
            Log Daily Sleep, Kitchen, Gym &amp; Wasted Hours
          </CardTitle>
          <CardDescription className="text-xs">
            Slept defaults to 7h/day. Elapsed focus hours without completed tasks automatically move into Wasted Hours (or enter a custom value to override).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSaveQuickLog}
            className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end"
          >
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Date</Label>
              <Input
                type="date"
                value={logDate}
                onChange={(e) => e.target.value && setLogDate(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Slept (default 7)</Label>
              <Input
                type="number"
                step="0.25"
                min="0"
                max="24"
                value={sleptInput}
                onChange={(e) => setSleptInput(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Kitchen Hours</Label>
              <Input
                type="number"
                step="0.25"
                min="0"
                max="24"
                value={kitchenInput}
                onChange={(e) => setKitchenInput(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Gym Hours</Label>
              <Input
                type="number"
                step="0.25"
                min="0"
                max="24"
                value={gymInput}
                onChange={(e) => setGymInput(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Wasted (blank = Auto EOD)</Label>
              <Input
                type="number"
                step="0.25"
                min="0"
                max="24"
                placeholder="Auto at EOD"
                value={wastedInput}
                onChange={(e) => setWastedInput(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <Button
              type="submit"
              disabled={isSavingLog || !uid}
              className="h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs"
            >
              <Save className="w-3.5 h-3.5 mr-1.5" />
              {isSavingLog ? "Saving..." : "Save Hours"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Overall Period Capacity Summary */}
      <Card>
        <CardContent className="p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-zinc-700 dark:text-zinc-200">
              Total Tracked in Period: {formatHours(report.totalTrackedHours)} /{" "}
              {formatHours(totalCapacityHours)} ({report.dayCount}{" "}
              {report.dayCount === 1 ? "day" : "days"})
            </span>
            <span className="text-zinc-500 dark:text-zinc-400">
              {accountedPct}% of total hours accounted for
            </span>
          </div>
          <Progress value={accountedPct} className="h-2.5" />
        </CardContent>
      </Card>

      {/* Chart (when > 1 day) OR Day Details (when 1 day) */}
      {period !== "day" && chartData.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">Hours Breakdown Chart</CardTitle>
            <CardDescription className="text-xs">
              Daily comparison of Slept, Kitchen, Valuable, and Work hours
              {report.dailyRows.length > 31 ? " (showing latest 31 days)" : ""}.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="dateLabel" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} unit="h" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Slept" stackId="a" fill="#6366f1" />
                <Bar dataKey="Kitchen" stackId="a" fill="#f59e0b" />
                <Bar dataKey="Gym" stackId="a" fill="#f43f5e" />
                <Bar dataKey="Valuable" stackId="a" fill="#10b981" />
                <Bar dataKey="Work" stackId="a" fill="#3b82f6" />
                <Bar dataKey="Wasted" stackId="a" fill="#ef4444" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {period === "day" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                Completed Tasks ({dayCompletedTasks.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {dayCompletedTasks.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">
                  No tasks completed on {formatDateUK(selectedDate)}.
                </p>
              ) : (
                <ul className="space-y-2">
                  {dayCompletedTasks.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between text-xs p-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800"
                    >
                      <span className="font-medium truncate pr-2">{t.title}</span>
                      <Badge variant="secondary" className="shrink-0 font-mono">
                        {t.actualHours ?? 1}h
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold flex items-center gap-2 text-blue-700 dark:text-blue-400">
                <Briefcase className="w-4 h-4" />
                Work Sessions ({dayWorkSessions.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {dayWorkSessions.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">
                  No work sessions logged on {formatDateUK(selectedDate)}.
                </p>
              ) : (
                <ul className="space-y-2">
                  {dayWorkSessions.map((ws) => (
                    <li
                      key={ws.id}
                      className="flex items-center justify-between text-xs p-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800"
                    >
                      <div className="truncate pr-2">
                        <span className="font-medium">{ws.companyName}</span>
                        <span className="text-zinc-500 ml-2">
                          ({ws.checkIn}–{ws.checkOut})
                        </span>
                      </div>
                      <Badge variant="secondary" className="shrink-0 font-mono">
                        {formatHours(ws.workedHours)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Daily Breakdown Table */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-bold">Daily Breakdown Report</CardTitle>
          <CardDescription className="text-xs">
            Click Edit on any day to adjust Slept or Kitchen hours.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {report.dailyRows.length === 0 ? (
            <div className="text-center py-8 text-xs text-zinc-500">
              No days in the selected range yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Slept</TableHead>
                    <TableHead>Kitchen</TableHead>
                    <TableHead>Gym</TableHead>
                    <TableHead>Valuable (Tasks)</TableHead>
                    <TableHead>Work</TableHead>
                    <TableHead>Wasted</TableHead>
                    <TableHead>Total Tracked</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.dailyRows.map((row) => (
                    <TableRow key={row.date}>
                      <TableCell className="font-medium text-xs whitespace-nowrap">
                        {formatDateUK(row.date)}
                        {row.date === todayGMT && (
                          <Badge variant="outline" className="ml-2 text-[10px] py-0">
                            Today
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                          {formatHours(row.sleptHours)}
                        </span>
                        {!row.hasCustomSleep && (
                          <span className="ml-1.5 text-[10px] text-zinc-400">(default)</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                        {formatHours(row.kitchenHours)}
                      </TableCell>
                      <TableCell className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                        {formatHours(row.gymHours)}
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatHours(row.valuableHours)}
                        </span>
                        {row.completedTaskCount > 0 && (
                          <span className="ml-1.5 text-[10px] text-zinc-400">
                            ({row.completedTaskCount})
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-semibold text-blue-600 dark:text-blue-400">
                          {formatHours(row.workHours)}
                        </span>
                        {row.workSessionCount > 0 && (
                          <span className="ml-1.5 text-[10px] text-zinc-400">
                            ({row.workSessionCount})
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-semibold text-red-600 dark:text-red-400">
                          {formatHours(row.wastedHours)}
                        </span>
                        {row.hasCustomWasted ? (
                          <span className="ml-1.5 text-[10px] text-zinc-400">(edited)</span>
                        ) : row.date === todayGMT && row.untrackedHours > 0 ? (
                          <span className="ml-1.5 text-[10px] text-zinc-400">
                            ({formatHours(row.untrackedHours)} at EOD)
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs font-bold">
                        {formatHours(row.totalTrackedHours)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          onClick={() => handleOpenEditRow(row)}
                        >
                          <Edit2 className="w-3.5 h-3.5 mr-1" />
                          Edit
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Day Hours Dialog */}
      <Dialog open={Boolean(editingRow)} onOpenChange={(o) => !o && setEditingRow(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              Edit Hours — {editingRow ? formatDateUK(editingRow.date) : ""}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Update slept hours (default 7h) and kitchen hours for this day.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Slept Hours</Label>
              <Input
                type="number"
                step="0.25"
                min="0"
                max="24"
                value={editSleep}
                onChange={(e) => setEditSleep(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Kitchen Hours</Label>
              <Input
                type="number"
                step="0.25"
                min="0"
                max="24"
                value={editKitchen}
                onChange={(e) => setEditKitchen(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Gym Hours</Label>
              <Input
                type="number"
                step="0.25"
                min="0"
                max="24"
                value={editGym}
                onChange={(e) => setEditGym(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium">Wasted Hours (blank = Auto EOD)</Label>
                {editWasted.trim() !== "" && (
                  <button
                    type="button"
                    onClick={() => setEditWasted("")}
                    className="text-[11px] text-emerald-600 hover:underline"
                  >
                    Reset to Auto
                  </button>
                )}
              </div>
              <Input
                type="number"
                step="0.25"
                min="0"
                max="24"
                placeholder="Auto (untracked at end of day)"
                value={editWasted}
                onChange={(e) => setEditWasted(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditingRow(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isSavingEdit}
              onClick={handleSaveEditRow}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isSavingEdit ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
