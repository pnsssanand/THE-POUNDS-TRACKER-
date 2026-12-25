import { useEffect, useMemo, useState } from "react";
import {
  Briefcase,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Coffee,
  Dumbbell,
  Film,
  Moon,
  Sparkles,
  Sun,
  Utensils,
  Zap,
  CheckCircle2,
  HeartHandshake,
} from "lucide-react";
import type { WorkSession } from "@/types";
import {
  analyzeDailyRoutineWithShifts,
  type RoutineBlockType,
} from "@/services/dailyRoutineService";
import {
  formatTime12h,
  getDayOfWeekFromDate,
  getGMTDateParts,
  timeToMinutes,
} from "@/services/availabilityService";
import { formatDateUK, formatHours } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface DailyRoutinePlannerCardProps {
  workSessions: WorkSession[];
}

const BLOCK_STYLE: Record<
  RoutineBlockType,
  { icon: typeof Moon; accent: string; chipBg: string }
> = {
  sleep: {
    icon: Moon,
    accent: "text-indigo-600 dark:text-indigo-400",
    chipBg: "bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200/70 dark:border-indigo-900/50",
  },
  routine: {
    icon: Sun,
    accent: "text-zinc-600 dark:text-zinc-400",
    chipBg: "bg-zinc-50 dark:bg-zinc-900/60 border-zinc-200/70 dark:border-zinc-800",
  },
  gym: {
    icon: Dumbbell,
    accent: "text-rose-600 dark:text-rose-400",
    chipBg: "bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/70 dark:border-rose-900/50",
  },
  meal: {
    icon: Coffee,
    accent: "text-amber-600 dark:text-amber-400",
    chipBg: "bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/70 dark:border-amber-900/50",
  },
  kitchen: {
    icon: Utensils,
    accent: "text-orange-600 dark:text-orange-400",
    chipBg: "bg-orange-50/70 dark:bg-orange-950/30 border-orange-200/70 dark:border-orange-900/50",
  },
  focus: {
    icon: Zap,
    accent: "text-emerald-600 dark:text-emerald-400",
    chipBg: "bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-900/60",
  },
  focus_relax: {
    icon: Film,
    accent: "text-teal-600 dark:text-teal-400",
    chipBg: "bg-teal-50/70 dark:bg-teal-950/30 border-teal-200/70 dark:border-teal-900/50",
  },
};

function formatBlockRange(start: string, end: string): string {
  const s = formatTime12h(start);
  const e = end === "24:00" ? "12:00 AM" : formatTime12h(end);
  return `${s} – ${e}`;
}

function addDaysISO(dateISO: string, delta: number): string {
  const [y = 2026, m = 1, d = 1] = dateISO.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
    dt.getUTCDate(),
  ).padStart(2, "0")}`;
}

export function DailyRoutinePlannerCard({ workSessions }: DailyRoutinePlannerCardProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const gmtNow = useMemo(() => getGMTDateParts(now), [now]);
  const todayISO = gmtNow.dateISO;
  const nowMinutes = gmtNow.minutesFromMidnight;

  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [showTimeline, setShowTimeline] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const isViewingToday = selectedDate === todayISO;
  const dayName = useMemo(() => getDayOfWeekFromDate(selectedDate), [selectedDate]);

  const analysis = useMemo(
    () => analyzeDailyRoutineWithShifts(selectedDate, workSessions),
    [selectedDate, workSessions],
  );

  const hasShift = analysis.todayShifts.length > 0;
  const focusAffected = analysis.affectedFocusHours > 0;

  return (
    <Card className="border-zinc-200 dark:border-zinc-800 shadow-xs overflow-hidden">
      <CardContent className="p-4 sm:p-5 space-y-4">
        {/* Header Row with Calendar Date Picker */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 leading-tight">
                Daily Routine &amp; Focus Plan
              </h2>
              <p className="text-[11px] text-zinc-500">
                {isViewingToday ? "Today • " : ""}
                {dayName}, {formatDateUK(selectedDate)} • Synced live with Work shifts
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Calendar Option */}
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-7 w-7"
                onClick={() => setSelectedDate((d) => addDaysISO(d, -1))}
                title="Previous day"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </Button>
              <Input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="h-7 w-32 text-[11px] px-2 bg-white dark:bg-zinc-950"
              />
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-7 w-7"
                onClick={() => setSelectedDate((d) => addDaysISO(d, 1))}
                title="Next day"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
              {!isViewingToday && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-[11px]"
                  onClick={() => setSelectedDate(todayISO)}
                >
                  Today
                </Button>
              )}
            </div>

            <Badge
              className={cn(
                "h-7 px-3 text-xs font-bold gap-1.5",
                focusAffected
                  ? "bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-950/70 dark:text-amber-200 border border-amber-300 dark:border-amber-800"
                  : "bg-emerald-600 hover:bg-emerald-600 text-white",
              )}
            >
              <Zap className="w-3.5 h-3.5" />
              {formatHours(analysis.remainingFocusHours)} / {analysis.plannedFocusHours}h Focus Left
            </Badge>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setShowTimeline((v) => !v)}
              className="h-7 px-2 text-xs text-zinc-500"
            >
              {showTimeline ? (
                <>
                  Hide Plan <ChevronUp className="w-3.5 h-3.5 ml-1" />
                </>
              ) : (
                <>
                  Show Plan <ChevronDown className="w-3.5 h-3.5 ml-1" />
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Shift & Meal/Kitchen Recovery Impact Callout */}
        <div
          className={cn(
            "p-3.5 rounded-xl border space-y-2.5",
            focusAffected
              ? "bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60"
              : "bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/60",
          )}
        >
          {focusAffected ? (
            <div className="flex items-start gap-2.5">
              <HeartHandshake className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-zinc-800 dark:text-zinc-200 space-y-1">
                <p className="font-semibold">
                  It&apos;s okay — {isViewingToday ? "today's" : `${formatDateUK(selectedDate)}'s`}{" "}
                  shift affected{" "}
                  <span className="text-amber-700 dark:text-amber-300">
                    {formatHours(analysis.shiftAffectedFocusHours)}
                  </span>{" "}
                  of your focused hours
                  {analysis.mealRecoveryHours > 0 && (
                    <>
                      {" "}+{" "}
                      <span className="text-orange-700 dark:text-orange-300">
                        {formatHours(analysis.mealRecoveryHours)}
                      </span>{" "}
                      moved for eating/kitchen after shift
                    </>
                  )}
                  . Your work matters too!
                </p>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                  Shift:{" "}
                  {analysis.todayShifts
                    .map(
                      (ws) =>
                        `${ws.companyName} (${formatTime12h(ws.checkIn)} – ${formatTime12h(
                          ws.checkOut,
                        )})`,
                    )
                    .join(", ")}
                  {analysis.affectedMealDetails.length > 0 && (
                    <>
                      {" • "}Meal/Kitchen shifted:{" "}
                      {analysis.affectedMealDetails
                        .map((m) => `${m.blockTitle} (${formatHours(m.affectedHours)})`)
                        .join(", ")}
                    </>
                  )}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                {hasShift
                  ? "This shift doesn't overlap your focus or meal slots — all 10h of focused hours are open!"
                  : `No shifts on ${formatDateUK(selectedDate)} — all 10h of your focused hours are open!`}
              </span>
            </div>
          )}

          {/* Remaining Focus Slots Chips */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
              Available focus slots ({formatHours(analysis.remainingFocusHours)}):
            </span>
            {analysis.remainingFocusSlots.length === 0 ? (
              <span className="text-[11px] text-zinc-500 italic">
                All focus slots are covered by shifts &amp; meal time — rest well!
              </span>
            ) : (
              analysis.remainingFocusSlots.map((slot, idx) => (
                <Badge
                  key={`${slot.start}-${slot.end}-${idx}`}
                  variant="outline"
                  className="bg-white dark:bg-zinc-950 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium gap-1"
                >
                  <Clock className="w-3 h-3" />
                  {slot.label} ({formatHours(slot.hours)})
                </Badge>
              ))
            )}
          </div>
        </div>

        {/* Full Daily Routine Timeline Grid */}
        {showTimeline && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {analysis.blocks.map((block) => {
              const style = BLOCK_STYLE[block.type];
              const Icon = style.icon;
              const startMin = timeToMinutes(block.start);
              const endMin = block.end === "24:00" ? 1440 : timeToMinutes(block.end);
              const isNow = isViewingToday && nowMinutes >= startMin && nowMinutes < endMin;

              return (
                <div
                  key={block.id}
                  className={cn(
                    "p-3 rounded-xl border transition-all flex flex-col justify-between gap-1.5",
                    block.status === "covered"
                      ? "bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/50 opacity-85"
                      : block.status === "partial"
                        ? "bg-amber-50/50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800/70"
                        : style.chipBg,
                    isNow && "ring-2 ring-emerald-500 ring-offset-1 dark:ring-offset-zinc-950",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Icon className={cn("w-3.5 h-3.5 shrink-0", style.accent)} />
                      <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                        {block.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {isNow && (
                        <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0">
                          NOW
                        </Badge>
                      )}
                      <span className="text-[10px] font-mono text-zinc-500">
                        {formatHours(block.durationHours)}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
                    {formatBlockRange(block.start, block.end)}
                  </div>

                  {block.status === "covered" ? (
                    <div className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1">
                      <Briefcase className="w-3 h-3" />
                      {block.mealRecoveryHours > 0
                        ? `Shift / meal recovery`
                        : `Covered by shift (${formatHours(block.affectedHours)})`}
                    </div>
                  ) : block.status === "partial" ? (
                    <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                      <Briefcase className="w-3 h-3" />
                      {formatHours(block.remainingHours)} left
                      {block.affectedHours > 0 ? ` • ${formatHours(block.affectedHours)} shift` : ""}
                      {block.mealRecoveryHours > 0
                        ? ` • ${formatHours(block.mealRecoveryHours)} meal`
                        : ""}
                    </div>
                  ) : block.isFocus ? (
                    <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                      Focus slot open
                    </div>
                  ) : (
                    <div className="text-[10px] text-zinc-500 truncate">{block.subtitle}</div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
