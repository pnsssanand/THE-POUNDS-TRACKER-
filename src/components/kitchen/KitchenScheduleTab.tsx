import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CalendarDays,
  Calendar,
  Clock,
  Coffee,
  Sun,
  Moon,
  Cookie,
  Plus,
  Edit2,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Sparkles,
  X,
} from "lucide-react";
import type { KitchenScheduleEntry, MealType, MealVariety } from "@/types";
import {
  addKitchenScheduleEntry,
  deleteKitchenScheduleEntry,
  updateKitchenScheduleEntry,
} from "@/services/kitchenService";
import {
  formatTime12h,
  getDayOfWeekFromDate,
  getGMTDateParts,
  getUKWeekDays,
  shiftWeekDate,
} from "@/services/availabilityService";
import { getMonthRange, shiftMonthStr } from "@/services/hoursService";
import { formatDateUK } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface KitchenScheduleTabProps {
  uid: string;
  scheduleEntries: KitchenScheduleEntry[];
  mealVarieties: MealVariety[];
  loading: boolean;
}

type ScheduleRangeMode = "day" | "week" | "month" | "all";

const MEAL_META: Record<
  MealType,
  { label: string; defaultTime: string; badgeClass: string; icon: typeof Coffee }
> = {
  breakfast: {
    label: "Breakfast",
    defaultTime: "08:30",
    badgeClass:
      "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    icon: Coffee,
  },
  lunch: {
    label: "Lunch",
    defaultTime: "13:00",
    badgeClass:
      "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    icon: Sun,
  },
  snacks: {
    label: "Snacks",
    defaultTime: "17:00",
    badgeClass:
      "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    icon: Cookie,
  },
  dinner: {
    label: "Dinner",
    defaultTime: "20:00",
    badgeClass:
      "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
    icon: Moon,
  },
};

function addDays(dateISO: string, delta: number): string {
  const [y = 1970, m = 1, d = 1] = dateISO.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
    dt.getUTCDate(),
  ).padStart(2, "0")}`;
}

function formatMonthYear(dateOrMonthISO: string): string {
  const [y = 2026, m = 1] = dateOrMonthISO.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "GMT",
    month: "long",
    year: "numeric",
  }).format(dt);
}

export function KitchenScheduleTab({
  uid,
  scheduleEntries,
  mealVarieties,
  loading,
}: KitchenScheduleTabProps) {
  const todayGMT = useMemo(() => getGMTDateParts(new Date()).dateISO, []);
  const currentMonthGMT = useMemo(() => todayGMT.slice(0, 7), [todayGMT]);

  const [rangeMode, setRangeMode] = useState<ScheduleRangeMode>("week");
  const [selectedDate, setSelectedDate] = useState<string>(todayGMT);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthGMT);
  const [mealFilter, setMealFilter] = useState<"all" | MealType>("all");

  // Quick Add state with Meal Variety autocomplete
  const [quickDish, setQuickDish] = useState("");
  const [selectedVariety, setSelectedVariety] = useState<MealVariety | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [quickDate, setQuickDate] = useState<string>(todayGMT);
  const [quickMealType, setQuickMealType] = useState<MealType>("breakfast");
  const [quickTime, setQuickTime] = useState<string>("08:30");
  const [isQuickAdding, setIsQuickAdding] = useState(false);

  // Edit Dialog state
  const [editingEntry, setEditingEntry] = useState<KitchenScheduleEntry | null>(null);
  const [editDish, setEditDish] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editMealType, setEditMealType] = useState<MealType>("breakfast");
  const [editImageUrl, setEditImageUrl] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Multi-select state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isDeletingSelected, setIsDeletingSelected] = useState(false);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    const allFilteredSelected =
      filteredEntries.length > 0 && filteredEntries.every((i) => selectedIds.has(i.id));
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredEntries.map((i) => i.id)));
    }
  };

  const handleDeleteSelected = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setIsDeletingSelected(true);
    try {
      await Promise.all(ids.map((id) => deleteKitchenScheduleEntry(uid, id)));
      toast.success(`Removed ${ids.length} scheduled meal${ids.length === 1 ? "" : "s"}`);
      setSelectedIds(new Set());
    } catch (err) {
      console.error("Failed to delete selected scheduled meals:", err);
      toast.error("Failed to remove selected meals");
    } finally {
      setIsDeletingSelected(false);
    }
  };

  // Suggestions from Meal Varieties while typing
  const suggestions = useMemo(() => {
    const q = quickDish.trim().toLowerCase();
    if (!q) return mealVarieties.slice(0, 6);
    return mealVarieties
      .filter((v) => v.name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [quickDish, mealVarieties]);

  const handleSelectSuggestion = (v: MealVariety) => {
    setSelectedVariety(v);
    setQuickDish(v.name);
    setQuickMealType(v.mealType);
    setQuickTime(MEAL_META[v.mealType].defaultTime);
    setShowSuggestions(false);
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickDish.trim();
    if (!trimmed) return;

    // If user didn't click suggestion, still match exact dish from Meal Varieties so image is included
    const matchedVariety =
      selectedVariety && selectedVariety.name.toLowerCase() === trimmed.toLowerCase()
        ? selectedVariety
        : mealVarieties.find((v) => v.name.toLowerCase() === trimmed.toLowerCase()) || null;

    setIsQuickAdding(true);
    try {
      await addKitchenScheduleEntry(uid, {
        date: quickDate || todayGMT,
        time: quickTime || MEAL_META[quickMealType].defaultTime,
        mealType: quickMealType,
        dishName: matchedVariety ? matchedVariety.name : trimmed,
        imageUrl: matchedVariety?.imageUrl,
        mealVarietyId: matchedVariety?.id,
      });
      toast.success(
        `Scheduled "${matchedVariety ? matchedVariety.name : trimmed}" for ${formatDateUK(
          quickDate || todayGMT,
        )}`,
      );
      setQuickDish("");
      setSelectedVariety(null);
      setShowSuggestions(false);
    } catch (err) {
      console.error("Failed to add to kitchen schedule:", err);
      toast.error("Failed to add to kitchen schedule");
    } finally {
      setIsQuickAdding(false);
    }
  };

  // Date range filtering
  const { rangeStart, rangeEnd, rangeLabel } = useMemo(() => {
    if (rangeMode === "day") {
      return {
        rangeStart: selectedDate,
        rangeEnd: selectedDate,
        rangeLabel: `${getDayOfWeekFromDate(selectedDate)}, ${formatDateUK(selectedDate)}`,
      };
    }
    if (rangeMode === "week") {
      const week = getUKWeekDays(selectedDate);
      return {
        rangeStart: week.startOfWeekISO,
        rangeEnd: week.endOfWeekISO,
        rangeLabel: `${week.days[0]?.formattedDate ?? formatDateUK(week.startOfWeekISO)} – ${
          week.days[6]?.formattedDate ?? formatDateUK(week.endOfWeekISO)
        }`,
      };
    }
    if (rangeMode === "month") {
      const { start, end } = getMonthRange(selectedMonth);
      return {
        rangeStart: start,
        rangeEnd: end,
        rangeLabel: formatMonthYear(selectedMonth),
      };
    }
    return {
      rangeStart: "",
      rangeEnd: "",
      rangeLabel: "All Scheduled Meals",
    };
  }, [rangeMode, selectedDate, selectedMonth]);

  const filteredEntries = useMemo(() => {
    return scheduleEntries
      .filter((entry) => {
        if (entry.date < todayGMT) return false;
        if (mealFilter !== "all" && entry.mealType !== mealFilter) return false;
        if (rangeMode !== "all") {
          if (rangeStart && entry.date < rangeStart) return false;
          if (rangeEnd && entry.date > rangeEnd) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return (a.time || "").localeCompare(b.time || "");
      });
  }, [scheduleEntries, mealFilter, rangeMode, rangeStart, rangeEnd, todayGMT]);

  // Group by date
  const groupedByDate = useMemo(() => {
    const map = new Map<string, KitchenScheduleEntry[]>();
    for (const entry of filteredEntries) {
      const list = map.get(entry.date) || [];
      list.push(entry);
      map.set(entry.date, list);
    }
    return Array.from(map.entries());
  }, [filteredEntries]);

  const mealCounts = useMemo(() => {
    let breakfast = 0;
    let lunch = 0;
    let snacks = 0;
    let dinner = 0;
    for (const e of filteredEntries) {
      if (e.mealType === "breakfast") breakfast++;
      else if (e.mealType === "lunch") lunch++;
      else if (e.mealType === "snacks") snacks++;
      else if (e.mealType === "dinner") dinner++;
    }
    return { total: filteredEntries.length, breakfast, lunch, snacks, dinner };
  }, [filteredEntries]);

  const handleNavigate = (dir: -1 | 1) => {
    if (rangeMode === "day") setSelectedDate((d) => addDays(d, dir));
    else if (rangeMode === "week") setSelectedDate((d) => shiftWeekDate(d, dir));
    else if (rangeMode === "month") setSelectedMonth((m) => shiftMonthStr(m, dir));
  };

  const openEdit = (entry: KitchenScheduleEntry) => {
    setEditingEntry(entry);
    setEditDish(entry.dishName);
    setEditDate(entry.date);
    setEditTime(entry.time || MEAL_META[entry.mealType].defaultTime);
    setEditMealType(entry.mealType);
    setEditImageUrl(entry.imageUrl || "");
    setEditNotes(entry.notes || "");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry || !editDish.trim()) return;
    setIsSavingEdit(true);
    try {
      await updateKitchenScheduleEntry(uid, editingEntry.id, {
        dishName: editDish.trim(),
        date: editDate,
        time: editTime,
        mealType: editMealType,
        imageUrl: editImageUrl.trim() || undefined,
        notes: editNotes.trim() || undefined,
      });
      toast.success("Schedule updated");
      setEditingEntry(null);
    } catch (err) {
      console.error("Failed to update schedule entry:", err);
      toast.error("Failed to update schedule entry");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDelete = async (entry: KitchenScheduleEntry) => {
    try {
      await deleteKitchenScheduleEntry(uid, entry.id);
      toast.success(`Removed "${entry.dishName}" from schedule`);
    } catch (err) {
      console.error("Failed to delete schedule entry:", err);
      toast.error("Failed to remove entry");
    }
  };

  return (
    <div className="space-y-6">
      {/* Range Switcher & Date Navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "day", label: "Day" },
              { id: "week", label: "Week" },
              { id: "month", label: "Month" },
              { id: "all", label: "All" },
            ] as const
          ).map((mode) => (
            <Button
              key={mode.id}
              type="button"
              size="sm"
              variant={rangeMode === mode.id ? "default" : "outline"}
              onClick={() => setRangeMode(mode.id)}
              className={cn(
                "h-9 px-3.5 text-xs font-semibold",
                rangeMode === mode.id &&
                  "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600",
              )}
            >
              {mode.label}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rangeMode !== "all" && (
            <>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-8 w-8"
                onClick={() => handleNavigate(-1)}
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              {rangeMode === "day" && (
                <Input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                  className="h-8 w-36 text-xs bg-white dark:bg-zinc-900"
                />
              )}
              {rangeMode === "month" && (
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
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 px-2.5 text-xs"
                onClick={() => {
                  setSelectedDate(todayGMT);
                  setSelectedMonth(currentMonthGMT);
                }}
              >
                Today
              </Button>
            </>
          )}
          <Badge variant="secondary" className="h-8 px-3 text-xs font-medium gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-emerald-600" />
            {rangeLabel}
          </Badge>
        </div>
      </div>

      {/* Quick Add Bar with Live Meal Varieties Autocomplete */}
      <Card className="shadow-xs overflow-visible">
        <CardContent className="p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span className="font-semibold flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              Quick Add to Kitchen Schedule
            </span>
            <span className="text-[11px]">
              Type a dish name to auto-fill with its image from Meal Varieties
            </span>
          </div>

          <form onSubmit={handleQuickAdd} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start">
            {/* Autocomplete Dish Input */}
            <div className="relative md:col-span-5">
              <div className="relative flex items-center">
                {selectedVariety?.imageUrl && (
                  <img
                    src={selectedVariety.imageUrl}
                    alt={selectedVariety.name}
                    className="w-7 h-7 rounded object-cover absolute left-1.5 border border-zinc-200 dark:border-zinc-700"
                  />
                )}
                <Input
                  placeholder="Type dish from Meal Varieties (e.g. Dosa)..."
                  value={quickDish}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                  onChange={(e) => {
                    setQuickDish(e.target.value);
                    setSelectedVariety(null);
                    setShowSuggestions(true);
                  }}
                  className={cn("h-10 text-sm pr-8", selectedVariety?.imageUrl && "pl-10")}
                />
                {quickDish && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickDish("");
                      setSelectedVariety(null);
                    }}
                    className="absolute right-2.5 text-zinc-400 hover:text-zinc-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute z-40 mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-xl max-h-64 overflow-y-auto p-1">
                  {suggestions.map((v) => {
                    const meta = MEAL_META[v.mealType] || MEAL_META.breakfast;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSelectSuggestion(v);
                        }}
                        className="w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-left transition-colors"
                      >
                        {v.imageUrl ? (
                          <img
                            src={v.imageUrl}
                            alt={v.name}
                            className="w-9 h-9 rounded-md object-cover shrink-0 border border-zinc-200 dark:border-zinc-800"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-md bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center shrink-0">
                            <ImageIcon className="w-4 h-4 text-zinc-400" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {v.name}
                          </div>
                          <div className="text-[10px] text-zinc-500">
                            {meta.label}
                            {v.ingredients ? ` • ${v.ingredients}` : ""}
                          </div>
                        </div>
                        <Badge variant="outline" className={cn("text-[10px] shrink-0", meta.badgeClass)}>
                          {meta.label}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Meal Type */}
            <div className="md:col-span-2">
              <Select
                value={quickMealType}
                onValueChange={(v) => {
                  const mt = v as MealType;
                  setQuickMealType(mt);
                  setQuickTime(MEAL_META[mt].defaultTime);
                }}
              >
                <SelectTrigger className="h-10 text-xs font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="breakfast">Breakfast</SelectItem>
                  <SelectItem value="lunch">Lunch</SelectItem>
                  <SelectItem value="snacks">Snacks</SelectItem>
                  <SelectItem value="dinner">Dinner</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Date (shows Day & Month below) */}
            <div className="md:col-span-2 space-y-1">
              <Input
                type="date"
                value={quickDate}
                onChange={(e) => e.target.value && setQuickDate(e.target.value)}
                className="h-10 text-xs"
              />
              <p className="text-[10px] text-zinc-400 px-1">
                {getDayOfWeekFromDate(quickDate)} • {formatMonthYear(quickDate)}
              </p>
            </div>

            {/* Time */}
            <div className="md:col-span-1">
              <Input
                type="time"
                value={quickTime}
                onChange={(e) => setQuickTime(e.target.value)}
                className="h-10 text-xs"
              />
            </div>

            {/* Submit */}
            <div className="md:col-span-2">
              <Button
                type="submit"
                disabled={isQuickAdding || !quickDish.trim()}
                className="w-full h-10 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4 mr-1" />
                {isQuickAdding ? "Adding..." : "Quick Add"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Meal Type Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "all", label: `All (${mealCounts.total})` },
            { id: "breakfast", label: `Breakfast (${mealCounts.breakfast})` },
            { id: "lunch", label: `Lunch (${mealCounts.lunch})` },
            { id: "snacks", label: `Snacks (${mealCounts.snacks})` },
            { id: "dinner", label: `Dinner (${mealCounts.dinner})` },
          ] as const
        ).map((pill) => (
          <Button
            key={pill.id}
            type="button"
            size="sm"
            variant={mealFilter === pill.id ? "default" : "outline"}
            onClick={() => setMealFilter(pill.id)}
            className={cn(
              "h-8 rounded-full text-xs font-medium",
              mealFilter === pill.id &&
                "bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-700",
            )}
          >
            {pill.label}
          </Button>
        ))}
      </div>

      {/* Scheduled Meals Grouped by Day / Date / Month */}
      {!loading && filteredEntries.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2.5 text-xs">
            <Checkbox
              checked={
                filteredEntries.length > 0 && filteredEntries.every((i) => selectedIds.has(i.id))
              }
              onCheckedChange={handleToggleSelectAll}
              id="kitchen-schedule-select-all"
            />
            <label htmlFor="kitchen-schedule-select-all" className="font-medium cursor-pointer">
              Select All ({filteredEntries.length})
            </label>
            {selectedIds.size > 0 && (
              <Badge variant="secondary" className="text-[11px]">
                {selectedIds.size} selected
              </Badge>
            )}
          </div>
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => setSelectedIds(new Set())}
              >
                Clear
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={isDeletingSelected}
                className="h-7 px-2.5 text-xs"
                onClick={handleDeleteSelected}
              >
                <Trash2 className="w-3.5 h-3.5 mr-1" />
                {isDeletingSelected ? "Removing..." : `Delete Selected (${selectedIds.size})`}
              </Button>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="text-center py-14 text-sm text-zinc-500 animate-pulse">
          Loading kitchen schedule...
        </div>
      ) : groupedByDate.length === 0 ? (
        <div className="text-center py-14 px-4 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 space-y-2">
          <CalendarDays className="w-8 h-8 text-zinc-400 mx-auto" />
          <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
            No meals scheduled in this period
          </p>
          <p className="text-xs text-zinc-500">
            Use Quick Add above (it pulls dish images from Meal Varieties) or right-click any dish in Meal Varieties!
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByDate.map(([dateStr, items]) => {
            const dayName = getDayOfWeekFromDate(dateStr);
            const monthLabel = formatMonthYear(dateStr);

            return (
              <div key={dateStr} className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
                  <CalendarDays className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {dayName}, {formatDateUK(dateStr)}
                  </h3>
                  <Badge variant="secondary" className="text-[11px] font-medium">
                    {monthLabel}
                  </Badge>
                  {dateStr === todayGMT && (
                    <Badge className="bg-emerald-600 text-white text-[10px]">Today</Badge>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {items.map((entry) => {
                    const meta = MEAL_META[entry.mealType] || MEAL_META.breakfast;
                    const MealIcon = meta.icon;
                    const hasImg = Boolean(entry.imageUrl && !brokenImages[entry.id]);

                    return (
                      <Card
                        key={entry.id}
                        className="overflow-hidden flex flex-col shadow-xs hover:shadow-md transition-shadow"
                      >
                        <div className="relative h-40 w-full bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center overflow-hidden border-b border-zinc-200/70 dark:border-zinc-800">
                          {hasImg ? (
                            <img
                              src={entry.imageUrl}
                              alt={entry.dishName}
                              className="w-full h-full object-contain"
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [entry.id]: true }))
                              }
                            />
                          ) : (
                            <ImageIcon className="w-8 h-8 text-zinc-400 opacity-40" />
                          )}

                          <Badge
                            variant="outline"
                            className={cn(
                              "absolute top-2.5 left-2.5 text-[11px] font-semibold gap-1 shadow-xs",
                              meta.badgeClass,
                            )}
                          >
                            <MealIcon className="w-3 h-3" />
                            {meta.label}
                          </Badge>

                          <Badge
                            variant="secondary"
                            className="absolute top-2.5 right-2.5 text-[11px] font-mono bg-black/75 text-white border-0 gap-1"
                          >
                            <Clock className="w-3 h-3" />
                            {formatTime12h(entry.time)}
                          </Badge>
                        </div>

                        <CardContent className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                              <Checkbox
                                checked={selectedIds.has(entry.id)}
                                onCheckedChange={() => toggleSelect(entry.id)}
                                aria-label={`Select ${entry.dishName}`}
                                className="mt-0.5 shrink-0"
                              />
                              <div className="min-w-0">
                                <h4 className="font-bold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                                  {entry.dishName}
                                </h4>
                                <p className="text-[11px] text-zinc-500 mt-0.5">
                                  {dayName} • {formatDateUK(entry.date)} • {formatTime12h(entry.time)}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-blue-600 hover:text-blue-700"
                                onClick={() => openEdit(entry)}
                                title="Edit scheduled meal"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-red-500 hover:text-red-600"
                                onClick={() => handleDelete(entry)}
                                title="Remove from schedule"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </div>

                          {entry.notes && (
                            <p className="text-xs text-zinc-500 italic line-clamp-2">
                              {entry.notes}
                            </p>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Scheduled Meal Dialog */}
      <Dialog open={Boolean(editingEntry)} onOpenChange={(o) => !o && setEditingEntry(null)}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Edit Scheduled Meal</DialogTitle>
            <DialogDescription className="text-xs">
              Update the dish, time, date, meal type, or image URL.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Dish Name *</Label>
              <Input
                value={editDish}
                onChange={(e) => setEditDish(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Date *</Label>
                <Input
                  type="date"
                  value={editDate}
                  onChange={(e) => e.target.value && setEditDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Time *</Label>
                <Input
                  type="time"
                  value={editTime}
                  onChange={(e) => setEditTime(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Meal Type *</Label>
                <Select
                  value={editMealType}
                  onValueChange={(v) => setEditMealType(v as MealType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="breakfast">Breakfast</SelectItem>
                    <SelectItem value="lunch">Lunch</SelectItem>
                    <SelectItem value="snacks">Snacks</SelectItem>
                    <SelectItem value="dinner">Dinner</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Image URL</Label>
              <Input
                placeholder="https://..."
                value={editImageUrl}
                onChange={(e) => setEditImageUrl(e.target.value)}
                className="text-xs"
              />
              {editImageUrl.trim() && (
                <div className="h-36 w-full rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center">
                  <img
                    src={editImageUrl.trim()}
                    alt="Preview"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Notes (optional)</Label>
              <Textarea
                rows={2}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingEntry(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSavingEdit}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {isSavingEdit ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
