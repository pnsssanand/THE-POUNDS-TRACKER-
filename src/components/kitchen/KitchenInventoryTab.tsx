import { useState, useMemo } from "react";
import {
  addKitchenItem,
  updateKitchenItem,
  deleteKitchenItem,
} from "../../services/kitchenService";
import {
  addShoppingItem,
  detectProduceCategory,
  SHOPPING_CATEGORIES,
  SHOPPING_UNITS,
} from "../../services/shoppingService";
import type { KitchenItem, PriceComparisonItem, ShoppingItem } from "@/types";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import { Checkbox } from "../ui/checkbox";
import { Progress } from "../ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  Package,
  AlertTriangle,
  CheckCircle2,
  ShoppingCart,
  Plus,
  Search,
  Edit2,
  Trash2,
  Minus,
} from "lucide-react";
import { toast } from "sonner";
import { formatMoney } from "../../lib/format";
import { cn } from "../../lib/utils";

interface KitchenInventoryTabProps {
  uid: string;
  kitchenItems: KitchenItem[];
  shoppingItems: ShoppingItem[];
  comparisonItems: PriceComparisonItem[];
  loading: boolean;
}

export function KitchenInventoryTab({
  uid,
  kitchenItems,
  shoppingItems,
  comparisonItems,
  loading,
}: KitchenInventoryTabProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "below50" | "ok">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  // Quick Add state
  const [quickName, setQuickName] = useState("");
  const [quickPercent, setQuickPercent] = useState("100");
  const [isQuickAdding, setIsQuickAdding] = useState(false);

  // Add/Edit Dialog state
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("Groceries");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState<string>("pcs");
  const [remainingPercent, setRemainingPercent] = useState<number>(100);
  const [estimatedPrice, setEstimatedPrice] = useState("");
  const [store, setStore] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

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
      filteredItems.length > 0 && filteredItems.every((i) => selectedIds.has(i.id));
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredItems.map((i) => i.id)));
    }
  };

  const handleDeleteSelected = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setIsDeletingSelected(true);
    try {
      await Promise.all(ids.map((id) => deleteKitchenItem(uid, id)));
      toast.success(`Deleted ${ids.length} kitchen item${ids.length === 1 ? "" : "s"}`);
      setSelectedIds(new Set());
    } catch (err) {
      console.error("Failed to delete selected kitchen items:", err);
      toast.error("Failed to delete selected items");
    } finally {
      setIsDeletingSelected(false);
    }
  };

  // Helper: check if item is already in the unbought shopping list
  const isInShoppingList = (itemName: string): boolean => {
    const normalized = itemName.trim().toLowerCase();
    return shoppingItems.some(
      (s) => !s.isBought && s.name.trim().toLowerCase() === normalized,
    );
  };

  // Auto-add item to shopping list when percentage drops below 20%, fetching saved UK price if available
  const ensureInShoppingListIfLow = async (item: {
    name: string;
    remainingPercent: number;
    quantity?: number | undefined;
    unit?: string | undefined;
    category?: string | undefined;
    estimatedPrice?: number | undefined;
    store?: string | undefined;
  }) => {
    if (item.remainingPercent >= 20) return;
    if (isInShoppingList(item.name)) {
      toast.info(
        `"${item.name}" is below 20% (${item.remainingPercent}%) and is already in your Shopping List.`,
      );
      return;
    }

    const normalized = item.name.trim().toLowerCase();
    const savedPriceItem = comparisonItems.find(
      (c) => c.name.trim().toLowerCase() === normalized,
    );
    const resolvedPrice =
      item.estimatedPrice && item.estimatedPrice > 0
        ? item.estimatedPrice
        : savedPriceItem?.ukPriceGbp || 0;

    const packQty = item.quantity || savedPriceItem?.quantity || 1;
    const packUnit = item.unit || savedPriceItem?.unit || "pcs";
    const packLabel = packQty !== 1 ? ` (${packQty} ${packUnit})` : "";

    await addShoppingItem(uid, {
      name: item.name.trim(),
      estimatedPrice: resolvedPrice,
      quantity: 1,
      unit: packQty !== 1 ? "pack" : packUnit,
      category: item.category || savedPriceItem?.category || "Groceries",
      store: item.store || "",
      isBought: false,
      notes: `Auto-added from Kitchen (${item.remainingPercent}% remaining)${packLabel}`,
    });

    toast.success(
      `"${item.name}" is below 20% (${item.remainingPercent}%) — automatically added to Shopping List${
        resolvedPrice > 0 ? ` (${formatMoney(resolvedPrice)})` : ""
      }!`,
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setCategory("Groceries");
    setQuantity("1");
    setUnit("pcs");
    setRemainingPercent(100);
    setEstimatedPrice("");
    setStore("");
    setNotes("");
  };

  const handleOpenAdd = () => {
    resetForm();
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (item: KitchenItem) => {
    setEditingId(item.id);
    setName(item.name);
    setCategory(item.category || "Groceries");
    setQuantity(String(item.quantity || 1));
    setUnit(item.unit || "pcs");
    setRemainingPercent(item.remainingPercent ?? 100);
    setEstimatedPrice(item.estimatedPrice ? String(item.estimatedPrice) : "");
    setStore(item.store || "");
    setNotes(item.notes || "");
    setIsDialogOpen(true);
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickName.trim()) return;

    const pct = Math.max(0, Math.min(100, Number(quickPercent) || 0));
    const detectedCat = detectProduceCategory(quickName) || "Groceries";
    setIsQuickAdding(true);
    try {
      const payload = {
        name: quickName.trim(),
        category: detectedCat,
        quantity: 1,
        unit: "pcs",
        remainingPercent: pct,
      };
      await addKitchenItem(uid, payload);
      await ensureInShoppingListIfLow(payload);
      setQuickName("");
      setQuickPercent("100");
      if (pct >= 20) {
        toast.success(`Added "${payload.name}" (${pct}%) to Kitchen.`);
      }
    } catch (err) {
      console.error("Failed to quick add kitchen item:", err);
      toast.error("Failed to add kitchen item");
    } finally {
      setIsQuickAdding(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const pct = Math.max(0, Math.min(100, Math.round(remainingPercent)));
    const parsedPrice = parseFloat(estimatedPrice);
    const input = {
      name: name.trim(),
      category: category || "Groceries",
      manualCategory: editingId ? true : undefined,
      quantity: Math.max(0.1, parseFloat(quantity) || 1),
      unit: unit || "pcs",
      remainingPercent: pct,
      estimatedPrice: !isNaN(parsedPrice) && parsedPrice > 0 ? parsedPrice : undefined,
      store: store.trim() || undefined,
      notes: notes.trim() || undefined,
    };

    setIsSubmitting(true);
    try {
      if (editingId) {
        await updateKitchenItem(uid, editingId, input);
        toast.success(`Updated "${input.name}" (${pct}% remaining).`);
      } else {
        await addKitchenItem(uid, input);
        if (pct >= 20) {
          toast.success(`Added "${input.name}" (${pct}% remaining).`);
        }
      }

      await ensureInShoppingListIfLow(input);
      setIsDialogOpen(false);
      resetForm();
    } catch (err) {
      console.error("Failed to save kitchen item:", err);
      toast.error("Failed to save kitchen item");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePercentAdjust = async (item: KitchenItem, newPercent: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(newPercent)));
    try {
      await updateKitchenItem(uid, item.id, { remainingPercent: clamped });
      if (clamped < 20) {
        await ensureInShoppingListIfLow({
          ...item,
          remainingPercent: clamped,
        });
      }
    } catch (err) {
      console.error("Failed to update remaining percentage:", err);
      toast.error("Failed to update percentage");
    }
  };

  const handleDelete = async (item: KitchenItem) => {
    if (!confirm(`Remove "${item.name}" from Kitchen Inventory?`)) return;
    try {
      await deleteKitchenItem(uid, item.id);
      toast.success(`Removed "${item.name}" from Kitchen.`);
    } catch (err) {
      console.error("Failed to delete kitchen item:", err);
      toast.error("Failed to delete item");
    }
  };

  // Summary metrics
  const totalCount = kitchenItems.length;
  const lowStockItems = useMemo(
    () => kitchenItems.filter((i) => (i.remainingPercent ?? 0) < 20),
    [kitchenItems],
  );
  const below50Items = useMemo(
    () => kitchenItems.filter((i) => (i.remainingPercent ?? 0) < 50),
    [kitchenItems],
  );
  const wellStockedCount = totalCount - lowStockItems.length;
  const syncedCount = useMemo(
    () => lowStockItems.filter((i) => isInShoppingList(i.name)).length,
    [lowStockItems, shoppingItems],
  );

  // Filtered list (stable alphabetical order so editing or adjusting % never jumps the item away from the user)
  const filteredItems = useMemo(() => {
    return kitchenItems
      .filter((item) => {
        const itemName = (item.name || "").toLowerCase();
        const matchesSearch =
          itemName.includes(searchTerm.toLowerCase()) ||
          (item.store && item.store.toLowerCase().includes(searchTerm.toLowerCase()));
        const pct = item.remainingPercent ?? 0;
        const isLow = pct < 20;
        const matchesStock =
          stockFilter === "all" ||
          (stockFilter === "low" && isLow) ||
          (stockFilter === "below50" && pct < 50) ||
          (stockFilter === "ok" && !isLow);
        const matchesCategory =
          categoryFilter === "all" || item.category === categoryFilter;
        return matchesSearch && matchesStock && matchesCategory;
      })
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [kitchenItems, searchTerm, stockFilter, categoryFilter]);

  return (
    <div className="space-y-6">
      {/* Top Action & Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="shadow-sm border-l-4 border-l-emerald-500">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium text-zinc-500">
              Total Kitchen Items
            </CardTitle>
            <Package className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalCount}</div>
            <p className="text-[11px] text-zinc-400 mt-0.5">Tracked pantry & fridge items</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm border-l-4 border-l-red-500">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium text-zinc-500">
              Low Stock (&lt; 20%)
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600 dark:text-red-400">
              {lowStockItems.length}
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5">Auto-added to Shopping List</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm border-l-4 border-l-blue-500">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium text-zinc-500">
              Well Stocked (≥ 20%)
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
              {wellStockedCount}
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5">Sufficient remaining stock</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm border-l-4 border-l-amber-500">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium text-zinc-500">
              Synced to Shopping
            </CardTitle>
            <ShoppingCart className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
              {syncedCount}
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5">Items queued in Shopping List</p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Add Bar + Detailed Add Button */}
      <Card className="shadow-sm">
        <CardContent className="p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <form onSubmit={handleQuickAdd} className="flex-1 flex flex-wrap sm:flex-nowrap gap-2">
            <Input
              placeholder="Quick add kitchen item (e.g. Basmati Rice, Milk, Cooking Oil)..."
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              className="flex-1 min-w-[200px]"
            />
            <div className="flex items-center gap-1.5 w-32 shrink-0">
              <Input
                type="number"
                min="0"
                max="100"
                value={quickPercent}
                onChange={(e) => setQuickPercent(e.target.value)}
                className="text-center font-mono"
                title="Remaining percentage (0-100%)"
              />
              <span className="text-xs font-semibold text-zinc-500">%</span>
            </div>
            <Button
              type="submit"
              disabled={isQuickAdding || !quickName.trim()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
            >
              <Plus className="w-4 h-4 mr-1" />
              Quick Add
            </Button>
          </form>

          <Button
            type="button"
            variant="outline"
            onClick={handleOpenAdd}
            className="border-emerald-500/40 text-emerald-700 dark:text-emerald-300 shrink-0"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Add Detailed Item
          </Button>
        </CardContent>
      </Card>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={stockFilter === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => setStockFilter("all")}
            className="h-8 text-xs"
          >
            All ({totalCount})
          </Button>
          <Button
            variant={stockFilter === "low" ? "destructive" : "outline"}
            size="sm"
            onClick={() => setStockFilter("low")}
            className="h-8 text-xs"
          >
            Below 20% ({lowStockItems.length})
          </Button>
          <Button
            variant={stockFilter === "below50" ? "default" : "outline"}
            size="sm"
            onClick={() => setStockFilter("below50")}
            className={cn(
              "h-8 text-xs",
              stockFilter === "below50"
                ? "bg-amber-600 hover:bg-amber-700 text-white"
                : "border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300",
            )}
          >
            Below 50% ({below50Items.length})
          </Button>
          <Button
            variant={stockFilter === "ok" ? "default" : "outline"}
            size="sm"
            onClick={() => setStockFilter("ok")}
            className="h-8 text-xs"
          >
            20%+ Stocked ({wellStockedCount})
          </Button>
        </div>

        <div className="flex gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <Input
              placeholder="Search kitchen items..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 h-9 text-sm"
            />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-40 h-9 text-xs">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {SHOPPING_CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Kitchen Items Grid/List */}
      {!loading && filteredItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2.5 text-xs">
            <Checkbox
              checked={
                filteredItems.length > 0 && filteredItems.every((i) => selectedIds.has(i.id))
              }
              onCheckedChange={handleToggleSelectAll}
              id="kitchen-inv-select-all"
            />
            <label htmlFor="kitchen-inv-select-all" className="font-medium cursor-pointer">
              Select All ({filteredItems.length})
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
                {isDeletingSelected ? "Deleting..." : `Delete Selected (${selectedIds.size})`}
              </Button>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-zinc-500 animate-pulse">
          Loading kitchen inventory...
        </div>
      ) : filteredItems.length === 0 ? (
        <Card className="shadow-sm">
          <CardContent className="py-12 text-center text-zinc-500">
            <Package className="w-10 h-10 mx-auto mb-2 text-zinc-300 dark:text-zinc-700" />
            <p className="font-medium">No kitchen items found</p>
            <p className="text-xs mt-1">
              Add your groceries above. Any item that drops below 20% will automatically be added to your Shopping List.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const pct = item.remainingPercent ?? 0;
            const isLow = pct < 20;
            const inCart = isInShoppingList(item.name);

            return (
              <Card
                key={item.id}
                className={cn(
                  "shadow-sm transition-all",
                  isLow
                    ? "border-red-300 dark:border-red-900 bg-red-50/30 dark:bg-red-950/10"
                    : "border-zinc-200 dark:border-zinc-800",
                )}
              >
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Checkbox
                        checked={selectedIds.has(item.id)}
                        onCheckedChange={() => toggleSelect(item.id)}
                        className="mt-1 shrink-0"
                        aria-label={`Select ${item.name}`}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100 truncate">
                            {item.name}
                          </h3>
                          <Badge variant="secondary" className="text-[11px]">
                            {item.category}
                          </Badge>
                          {isLow && (
                            <Badge
                              variant="destructive"
                              className="text-[10px] inline-flex items-center gap-1"
                            >
                              <ShoppingCart className="w-3 h-3" />
                              {inCart ? "Below 20% · In Shopping List" : "Below 20%"}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          {item.quantity} {item.unit}
                          {item.estimatedPrice ? ` · Est. ${formatMoney(item.estimatedPrice)}` : ""}
                          {item.store ? ` · ${item.store}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleOpenEdit(item)}
                        className="h-8 w-8 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                        title="Edit item"
                      >
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(item)}
                        className="h-8 w-8 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                        title="Delete item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Remaining Percentage Progress */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-500 font-medium">Remaining in Kitchen</span>
                      <span
                        className={cn(
                          "font-bold font-mono text-sm",
                          isLow
                            ? "text-red-600 dark:text-red-400"
                            : pct < 50
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-emerald-600 dark:text-emerald-400",
                        )}
                      >
                        {pct}%
                      </span>
                    </div>
                    <Progress
                      value={pct}
                      className={cn(
                        "h-2 bg-zinc-200 dark:bg-zinc-800",
                        isLow
                          ? "[&>div]:bg-red-500"
                          : pct < 50
                            ? "[&>div]:bg-amber-500"
                            : "[&>div]:bg-emerald-500",
                      )}
                    />
                  </div>

                  {/* Quick Percentage Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handlePercentAdjust(item, pct - 10)}
                        disabled={pct <= 0}
                        className="h-7 px-2 text-xs"
                      >
                        <Minus className="w-3 h-3 mr-0.5" />
                        10%
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handlePercentAdjust(item, pct + 10)}
                        disabled={pct >= 100}
                        className="h-7 px-2 text-xs"
                      >
                        <Plus className="w-3 h-3 mr-0.5" />
                        10%
                      </Button>
                    </div>

                    <div className="flex items-center gap-1">
                      {[10, 25, 50, 100].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handlePercentAdjust(item, preset)}
                          className={cn(
                            "px-2 py-0.5 text-[11px] rounded border font-medium transition-colors cursor-pointer",
                            pct === preset
                              ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900"
                              : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800",
                          )}
                        >
                          {preset}%
                        </button>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Kitchen Item Modal */}
      <Dialog
        open={isDialogOpen}
        onOpenChange={(o) => {
          setIsDialogOpen(o);
          if (!o) resetForm();
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Edit Kitchen Item" : "Add Kitchen Item"}
            </DialogTitle>
            <DialogDescription>
              Track what you have in your kitchen. Items below 20% automatically get added to your Shopping List.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Item Name *</Label>
              <Input
                required
                placeholder="e.g. Basmati Rice, Milk, Turmeric"
                value={name}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  if (!editingId) {
                    const detected = detectProduceCategory(val);
                    if (detected) setCategory(detected);
                  }
                }}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Quantity</Label>
                <Input
                  type="number"
                  step="any"
                  min="0.1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Unit</Label>
                <Select value={unit} onValueChange={setUnit}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SHOPPING_UNITS.map((u) => (
                      <SelectItem key={u} value={u}>
                        {u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SHOPPING_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Remaining Percentage</Label>
                <span
                  className={cn(
                    "font-mono font-bold text-sm",
                    remainingPercent < 20 ? "text-red-600" : "text-emerald-600",
                  )}
                >
                  {remainingPercent}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={remainingPercent}
                onChange={(e) => setRemainingPercent(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
              {remainingPercent < 20 && (
                <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Below 20% — will be automatically added to Shopping List on save.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Est. UK Price (£, optional)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={estimatedPrice}
                  onChange={(e) => setEstimatedPrice(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Store (optional)</Label>
                <Input
                  placeholder="e.g. Indian Store, Tesco"
                  value={store}
                  onChange={(e) => setStore(e.target.value)}
                />
              </div>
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
                disabled={isSubmitting}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {isSubmitting ? "Saving..." : editingId ? "Save Changes" : "Add Item"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
