import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  UtensilsCrossed,
  Coffee,
  Sun,
  Moon,
  Cookie,
  Plus,
  Search,
  Edit2,
  Trash2,
  Image as ImageIcon,
  Upload,
  Clock,
  X,
  CalendarPlus,
  Sparkles,
  Crop,
  RotateCcw,
  Copy,
  ClipboardPaste,
} from "lucide-react";
import type { MealType, MealVariety } from "@/types";
import {
  addKitchenScheduleEntry,
  addMealVariety,
  deleteMealVariety,
  updateMealVariety,
} from "@/services/kitchenService";
import { todayISO } from "@/lib/format";
import { uploadProfileImage } from "@/services/cloudinaryService";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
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

interface MealVarietiesTabProps {
  uid: string;
  mealVarieties: MealVariety[];
  loading: boolean;
}

const MEAL_TYPE_META: Record<
  MealType,
  { label: string; badgeClass: string; icon: typeof Coffee }
> = {
  breakfast: {
    label: "Breakfast",
    badgeClass:
      "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    icon: Coffee,
  },
  lunch: {
    label: "Lunch",
    badgeClass:
      "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    icon: Sun,
  },
  dinner: {
    label: "Dinner",
    badgeClass:
      "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
    icon: Moon,
  },
  snacks: {
    label: "Snacks",
    badgeClass:
      "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    icon: Cookie,
  },
};

export function MealVarietiesTab({ uid, mealVarieties, loading }: MealVarietiesTabProps) {
  const [filterType, setFilterType] = useState<"all" | MealType>("all");
  const [searchTerm, setSearchTerm] = useState("");

  // Quick Add state
  const [quickName, setQuickName] = useState("");
  const [quickMealType, setQuickMealType] = useState<MealType>("breakfast");
  const [isQuickAdding, setIsQuickAdding] = useState(false);

  // Add/Edit Dialog state
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MealVariety | null>(null);
  const [name, setName] = useState("");
  const [mealType, setMealType] = useState<MealType>("breakfast");
  const [imageUrl, setImageUrl] = useState("");
  const [imageZoom, setImageZoom] = useState<number>(1);
  const [imagePosX, setImagePosX] = useState<number>(50);
  const [imagePosY, setImagePosY] = useState<number>(50);
  const [imageEnhanced, setImageEnhanced] = useState<boolean>(true);
  const [prepTime, setPrepTime] = useState("");
  const [ingredients, setIngredients] = useState("");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingImg, setIsUploadingImg] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Add to Kitchen Schedule modal state
  const [schedulingItem, setSchedulingItem] = useState<MealVariety | null>(null);
  const [schedDate, setSchedDate] = useState<string>(() => todayISO());
  const [schedTime, setSchedTime] = useState<string>("08:30");
  const [schedMealType, setSchedMealType] = useState<MealType>("breakfast");
  const [isScheduling, setIsScheduling] = useState(false);

  // Copy & Paste to meal types state
  const [copiedItem, setCopiedItem] = useState<MealVariety | null>(null);
  const [copyDialogItem, setCopyDialogItem] = useState<MealVariety | null>(null);
  const [copyTargets, setCopyTargets] = useState<MealType[]>([]);
  const [isCopying, setIsCopying] = useState(false);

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
      filtered.length > 0 && filtered.every((i) => selectedIds.has(i.id));
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((i) => i.id)));
    }
  };

  const handleDeleteSelected = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setIsDeletingSelected(true);
    try {
      await Promise.all(ids.map((id) => deleteMealVariety(uid, id)));
      toast.success(`Deleted ${ids.length} meal variet${ids.length === 1 ? "y" : "ies"}`);
      setSelectedIds(new Set());
    } catch (err) {
      console.error("Failed to delete selected meal varieties:", err);
      toast.error("Failed to delete selected varieties");
    } finally {
      setIsDeletingSelected(false);
    }
  };

  const handleCopySelectedToBLD = async () => {
    const selectedItems = mealVarieties.filter((m) => selectedIds.has(m.id));
    if (selectedItems.length === 0) return;
    setIsCopying(true);
    try {
      let created = 0;
      const tasks: Promise<unknown>[] = [];
      for (const item of selectedItems) {
        for (const t of ["breakfast", "lunch", "dinner"] as MealType[]) {
          if (!hasDishInMealType(item.name, t)) {
            created++;
            tasks.push(
              addMealVariety(uid, {
                name: item.name,
                mealType: t,
                imageUrl: item.imageUrl,
                imageZoom: item.imageZoom,
                imagePosX: item.imagePosX,
                imagePosY: item.imagePosY,
                imageEnhanced: item.imageEnhanced,
                prepTimeMinutes: item.prepTimeMinutes,
                ingredients: item.ingredients,
                notes: item.notes,
              }),
            );
          }
        }
      }
      if (tasks.length === 0) {
        toast.info("Selected dishes already exist in Breakfast, Lunch, and Dinner.");
        return;
      }
      await Promise.all(tasks);
      toast.success(`Copied ${created} item${created === 1 ? "" : "s"} to B / L / D`);
      setSelectedIds(new Set());
    } catch (err) {
      console.error("Failed to copy selected items:", err);
      toast.error("Failed to copy selected items");
    } finally {
      setIsCopying(false);
    }
  };

  const hasDishInMealType = (dishName: string, type: MealType): boolean => {
    const normalized = dishName.trim().toLowerCase();
    return mealVarieties.some(
      (m) => m.mealType === type && m.name.trim().toLowerCase() === normalized,
    );
  };

  const openCopyDialog = (item: MealVariety) => {
    setCopyDialogItem(item);
    const mainTypes: MealType[] = ["breakfast", "lunch", "dinner"];
    const missingMain = mainTypes.filter((t) => !hasDishInMealType(item.name, t));
    setCopyTargets(missingMain);
  };

  const copyItemToTypes = async (item: MealVariety, targetTypes: MealType[]) => {
    const uniqueTargets = Array.from(new Set(targetTypes));
    const toCreate = uniqueTargets.filter((t) => !hasDishInMealType(item.name, t));
    const skippedCount = uniqueTargets.length - toCreate.length;

    if (toCreate.length === 0) {
      toast.info(`"${item.name}" already exists in the selected meal type(s).`);
      return;
    }

    setIsCopying(true);
    try {
      await Promise.all(
        toCreate.map((targetType) =>
          addMealVariety(uid, {
            name: item.name,
            mealType: targetType,
            imageUrl: item.imageUrl,
            imageZoom: item.imageZoom,
            imagePosX: item.imagePosX,
            imagePosY: item.imagePosY,
            imageEnhanced: item.imageEnhanced,
            prepTimeMinutes: item.prepTimeMinutes,
            ingredients: item.ingredients,
            notes: item.notes,
          }),
        ),
      );
      const labels = toCreate.map((t) => MEAL_TYPE_META[t].label).join(", ");
      toast.success(
        `Copied "${item.name}" to ${labels}${skippedCount > 0 ? ` (${skippedCount} already existed)` : ""}`,
      );
      setCopyDialogItem(null);
    } catch (err) {
      console.error("Failed to copy meal variety:", err);
      toast.error("Failed to copy dish to selected meal types");
    } finally {
      setIsCopying(false);
    }
  };

  const defaultTimeForMeal = (type: MealType): string => {
    switch (type) {
      case "breakfast":
        return "08:30";
      case "lunch":
        return "13:00";
      case "snacks":
        return "17:00";
      case "dinner":
        return "20:00";
    }
  };

  const openScheduleModal = (item: MealVariety) => {
    setSchedulingItem(item);
    setSchedDate(todayISO());
    setSchedMealType(item.mealType);
    setSchedTime(defaultTimeForMeal(item.mealType));
  };

  const handleQuickScheduleToday = async (item: MealVariety) => {
    try {
      await addKitchenScheduleEntry(uid, {
        date: todayISO(),
        time: defaultTimeForMeal(item.mealType),
        mealType: item.mealType,
        dishName: item.name,
        imageUrl: item.imageUrl,
        mealVarietyId: item.id,
      });
      toast.success(`Scheduled "${item.name}" for today (${MEAL_TYPE_META[item.mealType].label})`);
    } catch (err) {
      console.error("Failed to schedule meal:", err);
      toast.error("Failed to add to Kitchen Schedule");
    }
  };

  const handleConfirmSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedulingItem) return;
    setIsScheduling(true);
    try {
      await addKitchenScheduleEntry(uid, {
        date: schedDate,
        time: schedTime || defaultTimeForMeal(schedMealType),
        mealType: schedMealType,
        dishName: schedulingItem.name,
        imageUrl: schedulingItem.imageUrl,
        mealVarietyId: schedulingItem.id,
      });
      toast.success(`Added "${schedulingItem.name}" to Kitchen Schedule`);
      setSchedulingItem(null);
    } catch (err) {
      console.error("Failed to schedule meal:", err);
      toast.error("Failed to add to Kitchen Schedule");
    } finally {
      setIsScheduling(false);
    }
  };

  const counts = useMemo(() => {
    let breakfast = 0;
    let lunch = 0;
    let dinner = 0;
    let snacks = 0;
    for (const m of mealVarieties) {
      if (m.mealType === "breakfast") breakfast++;
      else if (m.mealType === "lunch") lunch++;
      else if (m.mealType === "dinner") dinner++;
      else if (m.mealType === "snacks") snacks++;
    }
    return { total: mealVarieties.length, breakfast, lunch, dinner, snacks };
  }, [mealVarieties]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return mealVarieties.filter((m) => {
      if (filterType !== "all" && m.mealType !== filterType) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.ingredients && m.ingredients.toLowerCase().includes(q)) ||
        (m.notes && m.notes.toLowerCase().includes(q))
      );
    });
  }, [mealVarieties, filterType, searchTerm]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickName.trim();
    if (!trimmed) return;
    setIsQuickAdding(true);
    try {
      await addMealVariety(uid, {
        name: trimmed,
        mealType: quickMealType,
      });
      setQuickName("");
      toast.success(`Added "${trimmed}" to ${MEAL_TYPE_META[quickMealType].label}`);
    } catch (err) {
      console.error("Failed to add meal variety:", err);
      toast.error("Failed to add meal variety");
    } finally {
      setIsQuickAdding(false);
    }
  };

  const openAddDialog = () => {
    setEditingItem(null);
    setName("");
    setMealType(filterType === "all" ? "breakfast" : filterType);
    setImageUrl("");
    setImageZoom(1);
    setImagePosX(50);
    setImagePosY(50);
    setImageEnhanced(true);
    setPrepTime("");
    setIngredients("");
    setNotes("");
    setIsDialogOpen(true);
  };

  const openEditDialog = (item: MealVariety) => {
    setEditingItem(item);
    setName(item.name);
    setMealType(item.mealType);
    setImageUrl(item.imageUrl || "");
    setImageZoom(item.imageZoom ?? 1);
    setImagePosX(item.imagePosX ?? 50);
    setImagePosY(item.imagePosY ?? 50);
    setImageEnhanced(item.imageEnhanced ?? true);
    setPrepTime(item.prepTimeMinutes !== undefined ? String(item.prepTimeMinutes) : "");
    setIngredients(item.ingredients || "");
    setNotes(item.notes || "");
    setIsDialogOpen(true);
  };

  /**
   * Attempts to bake crop + food-photo enhancement into an 800x450 JPEG and upload to Cloudinary.
   * Returns null if external URL blocks canvas CORS (in which case CSS crop/enhance metadata is saved).
   */
  const tryBakeCroppedEnhancedImage = async (
    srcUrl: string,
    zoom: number,
    posX: number,
    posY: number,
    enhanced: boolean,
  ): Promise<string | null> => {
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Image load failed"));
        img.src = srcUrl;
      });

      const targetW = 800;
      const targetH = 450;
      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;

      ctx.fillStyle = "#18181b";
      ctx.fillRect(0, 0, targetW, targetH);

      if (enhanced) {
        ctx.filter = "contrast(1.08) saturate(1.18) brightness(1.04)";
      }

      // Compute cover scale * zoom, anchored at (posX%, posY%)
      const baseScale = Math.max(targetW / img.naturalWidth, targetH / img.naturalHeight);
      const scale = baseScale * Math.max(1, zoom);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const dx = (targetW - drawW) * (posX / 100);
      const dy = (targetH - drawH) * (posY / 100);

      ctx.drawImage(img, dx, dy, drawW, drawH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", 0.9),
      );
      if (!blob) return null;

      const file = new File([blob], "dish-enhanced.jpg", { type: "image/jpeg" });
      const uploaded = await uploadProfileImage(file);
      return uploaded.secureUrl;
    } catch {
      return null;
    }
  };

  const handleUploadImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingImg(true);
    try {
      const res = await uploadProfileImage(file);
      setImageUrl(res.secureUrl);
      toast.success("Image uploaded!");
    } catch (err) {
      console.error("Image upload failed:", err);
      toast.error(err instanceof Error ? err.message : "Failed to upload image");
    } finally {
      setIsUploadingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSaveDialog = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Please enter a dish name");
      return;
    }

    const parsedPrep = prepTime.trim() ? parseInt(prepTime, 10) : undefined;
    let finalUrl = imageUrl.trim() || undefined;
    const trimmedIngredients = ingredients.trim() || undefined;
    const trimmedNotes = notes.trim() || undefined;

    const hasCustomFraming = imageZoom > 1 || imagePosX !== 50 || imagePosY !== 50 || imageEnhanced;

    setIsSaving(true);
    try {
      let baked = false;
      if (finalUrl && hasCustomFraming) {
        const bakedUrl = await tryBakeCroppedEnhancedImage(
          finalUrl,
          imageZoom,
          imagePosX,
          imagePosY,
          imageEnhanced,
        );
        if (bakedUrl) {
          finalUrl = bakedUrl;
          baked = true;
        }
      }

      const imageMeta =
        finalUrl && !baked
          ? {
              imageZoom,
              imagePosX,
              imagePosY,
              imageEnhanced,
            }
          : {
              imageZoom: 1,
              imagePosX: 50,
              imagePosY: 50,
              imageEnhanced: false,
            };

      if (editingItem) {
        await updateMealVariety(uid, editingItem.id, {
          name: trimmedName,
          mealType,
          imageUrl: finalUrl,
          ...imageMeta,
          prepTimeMinutes:
            parsedPrep !== undefined && !isNaN(parsedPrep) && parsedPrep >= 0
              ? parsedPrep
              : undefined,
          ingredients: trimmedIngredients,
          notes: trimmedNotes,
        });
        toast.success(`Updated "${trimmedName}"`);
      } else {
        await addMealVariety(uid, {
          name: trimmedName,
          mealType,
          imageUrl: finalUrl,
          ...imageMeta,
          prepTimeMinutes:
            parsedPrep !== undefined && !isNaN(parsedPrep) && parsedPrep >= 0
              ? parsedPrep
              : undefined,
          ingredients: trimmedIngredients,
          notes: trimmedNotes,
        });
        toast.success(`Added "${trimmedName}"`);
      }
      setIsDialogOpen(false);
    } catch (err) {
      console.error("Failed to save meal variety:", err);
      toast.error("Failed to save meal variety");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (item: MealVariety) => {
    try {
      await deleteMealVariety(uid, item.id);
      toast.success(`Deleted "${item.name}"`);
    } catch (err) {
      console.error("Failed to delete meal variety:", err);
      toast.error("Failed to delete meal variety");
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <Card className="border-l-4 border-l-emerald-500 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500">Total Varieties</p>
              <p className="text-2xl font-bold mt-1">{counts.total}</p>
              <p className="text-[11px] text-zinc-400 mt-0.5">All saved dishes</p>
            </div>
            <UtensilsCrossed className="w-5 h-5 text-emerald-500" />
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-amber-500 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500">Breakfast</p>
              <p className="text-2xl font-bold mt-1 text-amber-600 dark:text-amber-400">
                {counts.breakfast}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">Morning varieties</p>
            </div>
            <Coffee className="w-5 h-5 text-amber-500" />
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-teal-500 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500">Lunch</p>
              <p className="text-2xl font-bold mt-1 text-teal-600 dark:text-teal-400">
                {counts.lunch}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">Midday varieties</p>
            </div>
            <Sun className="w-5 h-5 text-teal-500" />
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-indigo-500 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500">Dinner</p>
              <p className="text-2xl font-bold mt-1 text-indigo-600 dark:text-indigo-400">
                {counts.dinner}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">Evening varieties</p>
            </div>
            <Moon className="w-5 h-5 text-indigo-500" />
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-rose-500 shadow-xs col-span-2 sm:col-span-1">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500">Snacks</p>
              <p className="text-2xl font-bold mt-1 text-rose-600 dark:text-rose-400">
                {counts.snacks}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">Light bites</p>
            </div>
            <Cookie className="w-5 h-5 text-rose-500" />
          </CardContent>
        </Card>
      </div>

      {/* Quick Add Bar */}
      <Card className="shadow-xs">
        <CardContent className="p-4">
          <form onSubmit={handleQuickAdd} className="flex flex-col sm:flex-row gap-2.5">
            <Input
              placeholder="Quick add dish (e.g. Masala Dosa, Poha, Chicken Biryani, Dal Tadka)..."
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              className="flex-1 h-10 text-sm"
            />
            <Select value={quickMealType} onValueChange={(v) => setQuickMealType(v as MealType)}>
              <SelectTrigger className="w-full sm:w-36 h-10 text-xs font-medium">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="breakfast">Breakfast</SelectItem>
                <SelectItem value="lunch">Lunch</SelectItem>
                <SelectItem value="dinner">Dinner</SelectItem>
                <SelectItem value="snacks">Snacks</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="submit"
              disabled={isQuickAdding || !quickName.trim()}
              className="h-10 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
            >
              <Plus className="w-4 h-4 mr-1" />
              Quick Add
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={openAddDialog}
              className="h-10 text-xs font-semibold border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 shrink-0"
            >
              <Plus className="w-4 h-4 mr-1" />
              Add With Image
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Filter Pills + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `All (${counts.total})` },
              { id: "breakfast", label: `Breakfast (${counts.breakfast})` },
              { id: "lunch", label: `Lunch (${counts.lunch})` },
              { id: "dinner", label: `Dinner (${counts.dinner})` },
              { id: "snacks", label: `Snacks (${counts.snacks})` },
            ] as const
          ).map((pill) => (
            <Button
              key={pill.id}
              type="button"
              size="sm"
              variant={filterType === pill.id ? "default" : "outline"}
              onClick={() => setFilterType(pill.id)}
              className={cn(
                "h-8 rounded-full text-xs font-medium",
                filterType === pill.id &&
                  "bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-700",
              )}
            >
              {pill.label}
            </Button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
          <Input
            placeholder="Search dishes or ingredients..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-8 h-9 text-xs"
          />
        </div>
      </div>

      {/* Meal Varieties Grid */}
      {loading ? (
        <div className="text-center py-14 text-sm text-zinc-500 animate-pulse">
          Loading meal varieties...
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-14 px-4 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 space-y-2">
          <UtensilsCrossed className="w-8 h-8 text-zinc-400 mx-auto" />
          <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
            No meal varieties found
          </p>
          <p className="text-xs text-zinc-500">
            Add your favorite breakfast, lunch, and dinner dishes above, and attach image URLs anytime!
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {copiedItem && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
              <div className="flex items-center gap-2 text-xs min-w-0">
                <ClipboardPaste className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="truncate">
                  Copied <strong>{copiedItem.name}</strong> — paste into:
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(["breakfast", "lunch", "dinner", "snacks"] as MealType[]).map((t) => {
                  const exists = hasDishInMealType(copiedItem.name, t);
                  return (
                    <Button
                      key={t}
                      type="button"
                      size="sm"
                      variant={exists ? "secondary" : "outline"}
                      disabled={isCopying || exists}
                      onClick={() => copyItemToTypes(copiedItem, [t])}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      {MEAL_TYPE_META[t].label}
                      {exists ? " ✓" : ""}
                    </Button>
                  );
                })}
                <Button
                  type="button"
                  size="sm"
                  disabled={isCopying}
                  onClick={() => copyItemToTypes(copiedItem, ["breakfast", "lunch", "dinner"])}
                  className="h-7 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  All 3 (B/L/D)
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => setCopiedItem(null)}
                  className="h-7 w-7 text-zinc-500"
                  title="Clear copied item"
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* Multi-select toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-2.5 text-xs">
              <Checkbox
                checked={filtered.length > 0 && filtered.every((i) => selectedIds.has(i.id))}
                onCheckedChange={handleToggleSelectAll}
                id="meal-varieties-select-all"
              />
              <label htmlFor="meal-varieties-select-all" className="font-medium cursor-pointer">
                Select All ({filtered.length})
              </label>
              {selectedIds.size > 0 && (
                <Badge variant="secondary" className="text-[11px]">
                  {selectedIds.size} selected
                </Badge>
              )}
            </div>
            {selectedIds.size > 0 && (
              <div className="flex flex-wrap items-center gap-2">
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
                  variant="outline"
                  disabled={isCopying}
                  className="h-7 px-2.5 text-xs border-violet-300 text-violet-700 hover:bg-violet-50 dark:border-violet-800 dark:text-violet-300"
                  onClick={handleCopySelectedToBLD}
                >
                  <Copy className="w-3.5 h-3.5 mr-1" />
                  {isCopying ? "Copying..." : "Copy to B / L / D"}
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
                  {isDeletingSelected ? "Deleting..." : `Delete (${selectedIds.size})`}
                </Button>
              </div>
            )}
          </div>

          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Tip: Right-click any dish card to schedule it or copy &amp; paste it into Breakfast, Lunch, Dinner, or Snacks.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const meta = MEAL_TYPE_META[item.mealType] || MEAL_TYPE_META.breakfast;
            const MealIcon = meta.icon;
            const hasValidImage = Boolean(item.imageUrl && !brokenImages[item.id]);

            return (
              <ContextMenu key={item.id}>
                <ContextMenuTrigger asChild>
                  <Card className="overflow-hidden flex flex-col shadow-xs hover:shadow-md transition-shadow cursor-context-menu">
                {/* Dish Image Preview */}
                <div className="relative h-44 w-full bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center overflow-hidden border-b border-zinc-200/70 dark:border-zinc-800">
                  {hasValidImage ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className={cn(
                        "w-full h-full transition-transform",
                        (item.imageZoom ?? 1) > 1 ||
                          (item.imagePosX ?? 50) !== 50 ||
                          (item.imagePosY ?? 50) !== 50
                          ? "object-cover"
                          : "object-contain",
                      )}
                      style={{
                        objectPosition: `${item.imagePosX ?? 50}% ${item.imagePosY ?? 50}%`,
                        transform:
                          (item.imageZoom ?? 1) > 1
                            ? `scale(${item.imageZoom})`
                            : undefined,
                        filter: item.imageEnhanced
                          ? "contrast(1.08) saturate(1.18) brightness(1.04)"
                          : undefined,
                      }}
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-zinc-400 gap-1.5">
                      <ImageIcon className="w-8 h-8 opacity-40" />
                      <span className="text-[11px]">No image yet — click Edit to add URL</span>
                    </div>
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

                  {item.prepTimeMinutes !== undefined && item.prepTimeMinutes > 0 && (
                    <Badge
                      variant="secondary"
                      className="absolute top-2.5 right-2.5 text-[11px] font-medium gap-1 bg-black/70 text-white border-0"
                    >
                      <Clock className="w-3 h-3" />
                      {item.prepTimeMinutes}m
                    </Badge>
                  )}
                </div>

                {/* Dish Details */}
                <CardContent className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Checkbox
                          checked={selectedIds.has(item.id)}
                          onCheckedChange={() => toggleSelect(item.id)}
                          aria-label={`Select ${item.name}`}
                          className="shrink-0"
                        />
                        <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100 leading-snug truncate">
                          {item.name}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                          onClick={() => openScheduleModal(item)}
                          title="Add to Kitchen Schedule"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-violet-600 hover:text-violet-700 hover:bg-violet-50 dark:hover:bg-violet-950/40"
                          onClick={() => openCopyDialog(item)}
                          title="Copy & paste to other meal types"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                          onClick={() => openEditDialog(item)}
                          title="Crop & enhance image"
                        >
                          <Crop className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                          onClick={() => openEditDialog(item)}
                          title="Edit dish & image URL"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          onClick={() => handleDelete(item)}
                          title="Delete dish"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    {item.ingredients && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-2">
                        <span className="font-semibold">Ingredients:</span> {item.ingredients}
                      </p>
                    )}

                    {item.notes && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 italic line-clamp-2">
                        {item.notes}
                      </p>
                    )}
                  </div>
                </CardContent>
                  </Card>
                </ContextMenuTrigger>
                <ContextMenuContent className="w-56">
                  <ContextMenuLabel className="truncate">{item.name}</ContextMenuLabel>
                  <ContextMenuSeparator />
                  <ContextMenuItem onClick={() => openScheduleModal(item)}>
                    <CalendarPlus className="w-4 h-4 mr-2 text-emerald-600" />
                    Add to Kitchen Schedule...
                  </ContextMenuItem>
                  <ContextMenuItem onClick={() => handleQuickScheduleToday(item)}>
                    <Clock className="w-4 h-4 mr-2 text-amber-600" />
                    Quick Schedule for Today
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    onClick={() => copyItemToTypes(item, ["breakfast", "lunch", "dinner"])}
                  >
                    <Copy className="w-4 h-4 mr-2 text-violet-600" />
                    Copy to B / L / D
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem onClick={() => openEditDialog(item)}>
                    <Edit2 className="w-4 h-4 mr-2 text-blue-600" />
                    Edit Dish &amp; Image URL
                  </ContextMenuItem>
                  <ContextMenuItem
                    onClick={() => handleDelete(item)}
                    className="text-red-600 focus:text-red-600"
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete Dish
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            );
          })}
          </div>
        </div>
      )}

      {/* Add / Edit Meal Variety Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[500px] max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingItem ? `Edit "${editingItem.name}"` : "Add Meal Variety"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Save a breakfast, lunch, dinner, or snack variety and attach an image URL or upload an image.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveDialog} className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Dish Name *</Label>
                <Input
                  placeholder="e.g. Masala Dosa"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Meal Type *</Label>
                <Select value={mealType} onValueChange={(v) => setMealType(v as MealType)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="breakfast">Breakfast</SelectItem>
                    <SelectItem value="lunch">Lunch</SelectItem>
                    <SelectItem value="dinner">Dinner</SelectItem>
                    <SelectItem value="snacks">Snacks</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Image URL + File Upload */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium">Image URL</Label>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleUploadImageFile}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isUploadingImg}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    <Upload className="w-3 h-3 mr-1" />
                    {isUploadingImg ? "Uploading..." : "Upload Image"}
                  </Button>
                </div>
              </div>

              <div className="relative">
                <Input
                  placeholder="https://example.com/dish-photo.jpg"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  className="pr-8 text-xs"
                />
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => setImageUrl("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                    title="Clear image URL"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {imageUrl.trim() && (
                <div className="space-y-2.5">
                  <div className="h-44 w-full rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center">
                    <img
                      src={imageUrl.trim()}
                      alt="Preview"
                      className={cn(
                        "w-full h-full transition-all",
                        imageZoom > 1 || imagePosX !== 50 || imagePosY !== 50
                          ? "object-cover"
                          : "object-contain",
                      )}
                      style={{
                        objectPosition: `${imagePosX}% ${imagePosY}%`,
                        transform: imageZoom > 1 ? `scale(${imageZoom})` : undefined,
                        filter: imageEnhanced
                          ? "contrast(1.08) saturate(1.18) brightness(1.04)"
                          : undefined,
                      }}
                    />
                  </div>

                  {/* Crop & Enhance Food Photo Controls */}
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                        <Crop className="w-3.5 h-3.5 text-emerald-600" />
                        Crop &amp; Enhance Food Image
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant={imageEnhanced ? "default" : "outline"}
                          onClick={() => setImageEnhanced((v) => !v)}
                          className={cn(
                            "h-6 px-2 text-[10px] gap-1",
                            imageEnhanced && "bg-emerald-600 hover:bg-emerald-700 text-white",
                          )}
                        >
                          <Sparkles className="w-3 h-3" />
                          {imageEnhanced ? "Enhanced" : "Enhance"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setImageZoom(1);
                            setImagePosX(50);
                            setImagePosY(50);
                            setImageEnhanced(true);
                          }}
                          className="h-6 px-2 text-[10px] text-zinc-500"
                        >
                          <RotateCcw className="w-3 h-3 mr-1" />
                          Reset
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 text-[10px] text-zinc-500">
                      <label className="space-y-1">
                        <span>Zoom ({imageZoom.toFixed(1)}x)</span>
                        <input
                          type="range"
                          min="1"
                          max="2.2"
                          step="0.05"
                          value={imageZoom}
                          onChange={(e) => setImageZoom(parseFloat(e.target.value))}
                          className="w-full accent-emerald-600"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Focus X ({imagePosX}%)</span>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          step="1"
                          value={imagePosX}
                          onChange={(e) => setImagePosX(parseInt(e.target.value, 10))}
                          className="w-full accent-emerald-600"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Focus Y ({imagePosY}%)</span>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          step="1"
                          value={imagePosY}
                          onChange={(e) => setImagePosY(parseInt(e.target.value, 10))}
                          className="w-full accent-emerald-600"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Prep Time (minutes, optional)</Label>
              <Input
                type="number"
                min="0"
                max="600"
                placeholder="e.g. 25"
                value={prepTime}
                onChange={(e) => setPrepTime(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Key Ingredients (optional)</Label>
              <Input
                placeholder="e.g. Rice batter, potatoes, onion, mustard seeds"
                value={ingredients}
                onChange={(e) => setIngredients(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Notes / Recipe Tip (optional)</Label>
              <Textarea
                rows={2}
                placeholder="Any cooking notes or variations..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving || isUploadingImg}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {isSaving ? "Saving..." : editingItem ? "Save Changes" : "Add Variety"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add to Kitchen Schedule Modal */}
      <Dialog
        open={Boolean(schedulingItem)}
        onOpenChange={(o) => !o && setSchedulingItem(null)}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-emerald-600" />
              Add to Kitchen Schedule
            </DialogTitle>
            <DialogDescription className="text-xs">
              Schedule <strong>{schedulingItem?.name}</strong> for a specific date, time, and meal.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmSchedule} className="space-y-4 py-2">
            {schedulingItem?.imageUrl && (
              <div className="h-36 w-full rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center">
                <img
                  src={schedulingItem.imageUrl}
                  alt={schedulingItem.name}
                  className="w-full h-full object-contain"
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Date *</Label>
                <Input
                  type="date"
                  value={schedDate}
                  onChange={(e) => e.target.value && setSchedDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Time *</Label>
                <Input
                  type="time"
                  value={schedTime}
                  onChange={(e) => setSchedTime(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Meal Type *</Label>
              <Select
                value={schedMealType}
                onValueChange={(v) => {
                  const mt = v as MealType;
                  setSchedMealType(mt);
                  setSchedTime(defaultTimeForMeal(mt));
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="breakfast">Breakfast</SelectItem>
                  <SelectItem value="lunch">Lunch</SelectItem>
                  <SelectItem value="dinner">Dinner</SelectItem>
                  <SelectItem value="snacks">Snacks</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSchedulingItem(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isScheduling}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {isScheduling ? "Scheduling..." : "Add to Schedule"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Copy & Paste Dish to Meal Types Dialog */}
      <Dialog
        open={Boolean(copyDialogItem)}
        onOpenChange={(o) => !o && setCopyDialogItem(null)}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Copy className="w-4 h-4 text-violet-600" />
              Copy &amp; Paste Dish
            </DialogTitle>
            <DialogDescription className="text-xs">
              Duplicate <strong>{copyDialogItem?.name}</strong> (with its image, crop, and details) into other meal types.
            </DialogDescription>
          </DialogHeader>

          {copyDialogItem && (
            <div className="space-y-4 py-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  Select meal types to paste into:
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-[11px]"
                  onClick={() => {
                    const main: MealType[] = ["breakfast", "lunch", "dinner"];
                    setCopyTargets(main.filter((t) => !hasDishInMealType(copyDialogItem.name, t)));
                  }}
                >
                  Select All 3 (B/L/D)
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(["breakfast", "lunch", "dinner", "snacks"] as MealType[]).map((t) => {
                  const meta = MEAL_TYPE_META[t];
                  const Icon = meta.icon;
                  const exists = hasDishInMealType(copyDialogItem.name, t);
                  const checked = copyTargets.includes(t);

                  return (
                    <button
                      key={t}
                      type="button"
                      disabled={exists}
                      onClick={() =>
                        setCopyTargets((prev) =>
                          prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t],
                        )
                      }
                      className={cn(
                        "flex items-center gap-2 p-2.5 rounded-xl border text-left text-xs font-medium transition-colors",
                        exists
                          ? "opacity-50 cursor-not-allowed bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
                          : checked
                            ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-800 dark:text-emerald-200"
                            : "bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900",
                      )}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div>{meta.label}</div>
                        {exists && (
                          <div className="text-[10px] text-zinc-400">Already added</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCopyDialogItem(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isCopying || !copyDialogItem || copyTargets.length === 0}
              onClick={() => copyDialogItem && copyItemToTypes(copyDialogItem, copyTargets)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isCopying ? "Copying..." : `Paste to ${copyTargets.length} Type${copyTargets.length === 1 ? "" : "s"}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
