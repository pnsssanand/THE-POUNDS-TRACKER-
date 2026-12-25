import { useState, useMemo } from "react";
import {
  addPriceComparisonItem,
  updatePriceComparisonItem,
  deletePriceComparisonItem,
  computePriceComparison,
  type VariationTier,
} from "../../services/kitchenService";
import {
  SHOPPING_CATEGORIES,
  SHOPPING_UNITS,
} from "../../services/shoppingService";
import type { PriceComparisonItem } from "@/types";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import { Checkbox } from "../ui/checkbox";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import {
  Scale,
  Plus,
  Search,
  Edit2,
  Trash2,
  TrendingUp,
  TrendingDown,
  ArrowLeftRight,
} from "lucide-react";
import { toast } from "sonner";
import { formatMoney, formatINR } from "../../lib/format";
import { cn } from "../../lib/utils";

interface PriceComparisonTabProps {
  uid: string;
  items: PriceComparisonItem[];
  gbpRate: number;
  loading: boolean;
}

export function PriceComparisonTab({
  uid,
  items,
  gbpRate,
  loading,
}: PriceComparisonTabProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [variationFilter, setVariationFilter] = useState<"all" | VariationTier>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  // Add/Edit Dialog state
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("Groceries");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState<string>("kg");
  const [ukPriceGbp, setUkPriceGbp] = useState("");
  const [indiaPriceInr, setIndiaPriceInr] = useState("");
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
      await Promise.all(ids.map((id) => deletePriceComparisonItem(uid, id)));
      toast.success(`Deleted ${ids.length} item${ids.length === 1 ? "" : "s"} permanently`);
      setSelectedIds(new Set());
    } catch (err) {
      console.error("Failed to delete selected price comparison items:", err);
      toast.error("Failed to delete selected items");
    } finally {
      setIsDeletingSelected(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setCategory("Groceries");
    setQuantity("1");
    setUnit("kg");
    setUkPriceGbp("");
    setIndiaPriceInr("");
    setNotes("");
  };

  const handleOpenAdd = () => {
    resetForm();
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (item: PriceComparisonItem) => {
    setEditingId(item.id);
    setName(item.name);
    setCategory(item.category || "Groceries");
    setQuantity(String(item.quantity || 1));
    setUnit(item.unit || "kg");
    setUkPriceGbp(item.ukPriceGbp ? String(item.ukPriceGbp) : "");
    setIndiaPriceInr(item.indiaPriceInr ? String(item.indiaPriceInr) : "");
    setNotes(item.notes || "");
    setIsDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const parsedUk = parseFloat(ukPriceGbp) || 0;
    const parsedIndia = parseFloat(indiaPriceInr) || 0;

    const input = {
      name: name.trim(),
      category: category || "Groceries",
      manualCategory: editingId ? true : undefined,
      quantity: Math.max(0.01, parseFloat(quantity) || 1),
      unit: unit || "kg",
      ukPriceGbp: Math.max(0, parsedUk),
      indiaPriceInr: Math.max(0, parsedIndia),
      notes: notes.trim() || undefined,
    };

    setIsSubmitting(true);
    try {
      if (editingId) {
        await updatePriceComparisonItem(uid, editingId, input);
        toast.success(`Updated price comparison for "${input.name}".`);
      } else {
        await addPriceComparisonItem(uid, input);
        toast.success(`Added "${input.name}" to Price Comparison.`);
      }
      setIsDialogOpen(false);
      resetForm();
    } catch (err) {
      console.error("Failed to save price comparison item:", err);
      toast.error("Failed to save item");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (item: PriceComparisonItem) => {
    if (!confirm(`Delete "${item.name}" from Price Comparison?`)) return;
    try {
      await deletePriceComparisonItem(uid, item.id);
      toast.success(`Deleted "${item.name}".`);
    } catch (err) {
      console.error("Failed to delete item:", err);
      toast.error("Failed to delete item");
    }
  };

  // Enrich items with computed stats
  const enrichedItems = useMemo(() => {
    return items.map((item) => ({
      ...item,
      stats: computePriceComparison(item.ukPriceGbp, item.indiaPriceInr, gbpRate),
    }));
  }, [items, gbpRate]);

  // Counts per variation tier
  const tierCounts = useMemo(() => {
    let small = 0;
    let medium = 0;
    let high = 0;
    let pending = 0;
    for (const item of enrichedItems) {
      if (item.stats.tier === "small") small++;
      else if (item.stats.tier === "medium") medium++;
      else if (item.stats.tier === "high") high++;
      else pending++;
    }
    return { all: enrichedItems.length, small, medium, high, pending };
  }, [enrichedItems]);

  // Overall summary across all saved items that have both UK & India prices entered
  const overallSummary = useMemo(() => {
    const compared = enrichedItems.filter(
      (i) => i.ukPriceGbp > 0 && i.indiaPriceInr > 0,
    );
    const totalUkGbp = compared.reduce((acc, i) => acc + i.ukPriceGbp, 0);
    const totalUkInr = compared.reduce((acc, i) => acc + i.stats.ukPriceInr, 0);
    const totalIndiaInr = compared.reduce((acc, i) => acc + i.indiaPriceInr, 0);
    const totalIndiaGbp = gbpRate > 0 ? totalIndiaInr / gbpRate : 0;

    const totalDiffInr = totalUkInr - totalIndiaInr;
    const totalDiffGbp = totalUkGbp - totalIndiaGbp;
    const overallVariationPercent =
      totalIndiaInr > 0
        ? Math.round(((totalUkInr - totalIndiaInr) / totalIndiaInr) * 1000) / 10
        : 0;

    return {
      comparedCount: compared.length,
      totalUkGbp,
      totalUkInr,
      totalIndiaInr,
      totalIndiaGbp,
      totalDiffInr,
      totalDiffGbp,
      overallVariationPercent,
    };
  }, [enrichedItems, gbpRate]);

  // Filtered list
  const filteredItems = useMemo(() => {
    return enrichedItems.filter((item) => {
      const matchesSearch = item.name
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
      const matchesTier =
        variationFilter === "all" || item.stats.tier === variationFilter;
      const matchesCategory =
        categoryFilter === "all" || item.category === categoryFilter;
      return matchesSearch && matchesTier && matchesCategory;
    });
  }, [enrichedItems, searchTerm, variationFilter, categoryFilter]);

  // Live modal preview
  const modalPreview = useMemo(() => {
    const uk = parseFloat(ukPriceGbp) || 0;
    const ind = parseFloat(indiaPriceInr) || 0;
    return computePriceComparison(uk, ind, gbpRate);
  }, [ukPriceGbp, indiaPriceInr, gbpRate]);

  const formatInrRaw = (val: number) =>
    `₹${Math.round(val).toLocaleString("en-IN")}`;

  return (
    <div className="space-y-6">
      {/* Overall Saved Items Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="shadow-sm border-l-4 border-l-blue-500">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium text-zinc-500">
              Overall UK Total ({overallSummary.comparedCount} items)
            </CardTitle>
            <Scale className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatMoney(overallSummary.totalUkGbp)}
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              ≈ {formatInrRaw(overallSummary.totalUkInr)} (at £1 = ₹{gbpRate})
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm border-l-4 border-l-emerald-500">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium text-zinc-500">
              Overall India Total
            </CardTitle>
            <ArrowLeftRight className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatInrRaw(overallSummary.totalIndiaInr)}
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              ≈ {formatMoney(overallSummary.totalIndiaGbp)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm border-l-4 border-l-rose-500">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium text-zinc-500">
              Overall Difference
            </CardTitle>
            {overallSummary.totalDiffInr >= 0 ? (
              <TrendingUp className="h-4 w-4 text-rose-500" />
            ) : (
              <TrendingDown className="h-4 w-4 text-emerald-500" />
            )}
          </CardHeader>
          <CardContent>
            <div
              className={cn(
                "text-2xl font-bold",
                overallSummary.totalDiffInr > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400",
              )}
            >
              {overallSummary.totalDiffInr >= 0 ? "+" : "-"}
              {formatInrRaw(Math.abs(overallSummary.totalDiffInr))}
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              {overallSummary.totalDiffGbp >= 0 ? "+" : "-"}
              {formatMoney(Math.abs(overallSummary.totalDiffGbp))} vs India
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm border-l-4 border-l-amber-500">
          <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
            <CardTitle className="text-xs font-medium text-zinc-500">
              Overall Price Variation
            </CardTitle>
            <Scale className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div
              className={cn(
                "text-2xl font-bold",
                Math.abs(overallSummary.overallVariationPercent) <= 25
                  ? "text-emerald-600 dark:text-emerald-400"
                  : Math.abs(overallSummary.overallVariationPercent) <= 75
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-rose-600 dark:text-rose-400",
              )}
            >
              {overallSummary.overallVariationPercent > 0 ? "+" : ""}
              {overallSummary.overallVariationPercent}%
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Across all saved items with India price
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Variation Filter Pills + Add Button */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={variationFilter === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => setVariationFilter("all")}
            className="h-8 text-xs"
          >
            All ({tierCounts.all})
          </Button>
          <Button
            variant={variationFilter === "small" ? "default" : "outline"}
            size="sm"
            onClick={() => setVariationFilter("small")}
            className={cn(
              "h-8 text-xs",
              variationFilter !== "small" &&
                "border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300",
            )}
          >
            Small Variation ≤ 25% ({tierCounts.small})
          </Button>
          <Button
            variant={variationFilter === "medium" ? "default" : "outline"}
            size="sm"
            onClick={() => setVariationFilter("medium")}
            className={cn(
              "h-8 text-xs",
              variationFilter !== "medium" &&
                "border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300",
            )}
          >
            Medium 26%–75% ({tierCounts.medium})
          </Button>
          <Button
            variant={variationFilter === "high" ? "default" : "outline"}
            size="sm"
            onClick={() => setVariationFilter("high")}
            className={cn(
              "h-8 text-xs",
              variationFilter !== "high" &&
                "border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300",
            )}
          >
            High &gt; 75% ({tierCounts.high})
          </Button>
          {tierCounts.pending > 0 && (
            <Button
              variant={variationFilter === "pending" ? "default" : "outline"}
              size="sm"
              onClick={() => setVariationFilter("pending")}
              className="h-8 text-xs"
            >
              Needs Price ({tierCounts.pending})
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-48">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <Input
              placeholder="Search items..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 h-9 text-sm"
            />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-36 h-9 text-xs">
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
          <Button
            onClick={handleOpenAdd}
            className="bg-emerald-600 hover:bg-emerald-700 text-white h-9 text-xs font-semibold shrink-0"
          >
            <Plus className="w-4 h-4 mr-1" />
            Add Grocery Item
          </Button>
        </div>
      </div>

      {/* Comparison Table */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900">
          <span className="text-xs font-semibold text-red-700 dark:text-red-300">
            {selectedIds.size} item{selectedIds.size === 1 ? "" : "s"} selected
          </span>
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
        </div>
      )}

      <Card className="shadow-sm">
        <CardContent className="p-0">
          {loading ? (
            <div className="py-12 text-center text-zinc-500 animate-pulse">
              Loading price comparisons...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 text-center text-zinc-500">
              <Scale className="w-10 h-10 mx-auto mb-2 text-zinc-300 dark:text-zinc-700" />
              <p className="font-medium">No grocery items match this filter</p>
              <p className="text-xs mt-1">
                Add grocery items with their UK price and India price to compare price differences & variations.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        checked={
                          filteredItems.length > 0 &&
                          filteredItems.every((i) => selectedIds.has(i.id))
                        }
                        onCheckedChange={handleToggleSelectAll}
                        aria-label="Select all price comparison items"
                      />
                    </TableHead>
                    <TableHead>Item & Qty</TableHead>
                    <TableHead>UK Price</TableHead>
                    <TableHead>India Price (Same Qty)</TableHead>
                    <TableHead>Clear Difference</TableHead>
                    <TableHead>Variation</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems.map((item) => {
                    const { stats } = item;
                    const hasUkPrice = item.ukPriceGbp > 0;
                    const hasIndiaPrice = item.indiaPriceInr > 0;
                    const hasBothPrices = hasUkPrice && hasIndiaPrice;

                    return (
                      <TableRow
                        key={item.id}
                        className={cn(selectedIds.has(item.id) && "bg-emerald-50/50 dark:bg-emerald-950/20")}
                      >
                        <TableCell>
                          <Checkbox
                            checked={selectedIds.has(item.id)}
                            onCheckedChange={() => toggleSelect(item.id)}
                            aria-label={`Select ${item.name}`}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {item.name}
                          </div>
                          <div className="text-xs text-zinc-500 flex items-center gap-1.5 mt-0.5">
                            <span>
                              {item.quantity} {item.unit}
                            </span>
                            <span>·</span>
                            <span>{item.category}</span>
                          </div>
                        </TableCell>

                        <TableCell>
                          {hasUkPrice ? (
                            <div>
                              <div className="font-bold text-zinc-900 dark:text-zinc-100">
                                {formatMoney(item.ukPriceGbp)}
                              </div>
                              <div className="text-xs text-zinc-500">
                                ≈ {formatINR(item.ukPriceGbp, gbpRate)}
                              </div>
                            </div>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenEdit(item)}
                              className="h-7 text-xs border-blue-300 text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300"
                            >
                              + Add UK Price
                            </Button>
                          )}
                        </TableCell>

                        <TableCell>
                          {hasIndiaPrice ? (
                            <div>
                              <div className="font-bold text-emerald-700 dark:text-emerald-400">
                                {formatInrRaw(item.indiaPriceInr)}
                              </div>
                              <div className="text-xs text-zinc-500">
                                ≈ {formatMoney(stats.indiaPriceGbp)}
                              </div>
                            </div>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenEdit(item)}
                              className="h-7 text-xs border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300"
                            >
                              + Add India Price
                            </Button>
                          )}
                        </TableCell>

                        <TableCell>
                          {hasBothPrices ? (
                            <div>
                              <div
                                className={cn(
                                  "font-bold",
                                  stats.diffInr > 0
                                    ? "text-rose-600 dark:text-rose-400"
                                    : "text-emerald-600 dark:text-emerald-400",
                                )}
                              >
                                {stats.diffInr >= 0 ? "+" : "-"}
                                {formatInrRaw(Math.abs(stats.diffInr))}
                              </div>
                              <div className="text-xs text-zinc-500">
                                {stats.diffGbp >= 0 ? "+" : "-"}
                                {formatMoney(Math.abs(stats.diffGbp))}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-zinc-400">—</span>
                          )}
                        </TableCell>

                        <TableCell>
                          {hasBothPrices ? (
                            <Badge
                              variant="outline"
                              className={cn(
                                "font-mono font-bold text-xs",
                                stats.tier === "small"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                                  : stats.tier === "medium"
                                    ? "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800"
                                    : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
                              )}
                            >
                              {stats.variationPercent > 0 ? "+" : ""}
                              {stats.variationPercent}% ({stats.tier})
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-[11px]">
                              Pending
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell className="text-right whitespace-nowrap">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleOpenEdit(item)}
                            className="text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/40 mr-1"
                            title="Edit item or India price"
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDelete(item)}
                            className="text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                            title="Delete item"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Grocery Price Comparison Modal */}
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
              {editingId ? "Edit Grocery Price Comparison" : "Add Grocery Item for Comparison"}
            </DialogTitle>
            <DialogDescription>
              Enter the UK price (£) and the price in India (₹) for the same quantity. You can leave India price blank and edit it later.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Grocery Item Name *</Label>
              <Input
                required
                placeholder="e.g. Basmati Rice, Okra, Toor Dal"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Quantity *</Label>
                <Input
                  required
                  type="number"
                  step="any"
                  min="0.01"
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

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>UK Price (£)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={ukPriceGbp}
                  onChange={(e) => setUkPriceGbp(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>India Price (₹, same qty)</Label>
                <Input
                  type="number"
                  step="1"
                  min="0"
                  placeholder="Optional — edit later"
                  value={indiaPriceInr}
                  onChange={(e) => setIndiaPriceInr(e.target.value)}
                />
              </div>
            </div>

            {/* Live Difference Preview */}
            {(parseFloat(ukPriceGbp) || 0) > 0 && (parseFloat(indiaPriceInr) || 0) > 0 && (
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-zinc-500">UK Price in INR:</span>
                  <span className="font-semibold">{formatInrRaw(modalPreview.ukPriceInr)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Clear Difference:</span>
                  <span
                    className={cn(
                      "font-bold",
                      modalPreview.diffInr > 0 ? "text-rose-600" : "text-emerald-600",
                    )}
                  >
                    {modalPreview.diffInr >= 0 ? "+" : "-"}
                    {formatInrRaw(Math.abs(modalPreview.diffInr))} (
                    {modalPreview.diffGbp >= 0 ? "+" : "-"}
                    {formatMoney(Math.abs(modalPreview.diffGbp))})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Variation:</span>
                  <span className="font-bold">
                    {modalPreview.variationPercent > 0 ? "+" : ""}
                    {modalPreview.variationPercent}% ({modalPreview.tier})
                  </span>
                </div>
              </div>
            )}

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
