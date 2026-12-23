import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { useAuth } from "../contexts/AuthContext";
import {
  subscribeKitchenItems,
  subscribePriceComparisons,
  subscribeMealVarieties,
  subscribeKitchenSchedule,
  addPriceComparisonItem,
  deletePriceComparisonItem,
  updateKitchenItem,
  updatePriceComparisonItem,
} from "../services/kitchenService";
import { subscribeShoppingItems, detectItemCategory } from "../services/shoppingService";
import { getSettings } from "../services/userService";
import { setStoredGbpRate } from "../lib/format";
import { useLiveGbpRate } from "../services/exchangeRateService";
import type {
  KitchenItem,
  KitchenScheduleEntry,
  MealVariety,
  PriceComparisonItem,
  ShoppingItem,
  UserSettings,
} from "../types";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { ChefHat, Package, Scale, UtensilsCrossed, CalendarDays } from "lucide-react";
import { KitchenInventoryTab } from "../components/kitchen/KitchenInventoryTab";
import { PriceComparisonTab } from "../components/kitchen/PriceComparisonTab";
import { MealVarietiesTab } from "../components/kitchen/MealVarietiesTab";
import { KitchenScheduleTab } from "../components/kitchen/KitchenScheduleTab";

export const Route = createFileRoute("/kitchen")({
  component: KitchenPage,
});

export function KitchenPage() {
  const { user } = useAuth();
  const uid = user?.uid;

  const [kitchenItems, setKitchenItems] = useState<KitchenItem[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [comparisonItems, setComparisonItems] = useState<PriceComparisonItem[]>([]);
  const [mealVarieties, setMealVarieties] = useState<MealVariety[]>([]);
  const [kitchenSchedule, setKitchenSchedule] = useState<KitchenScheduleEntry[]>([]);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loadingKitchen, setLoadingKitchen] = useState(true);
  const [loadingComparison, setLoadingComparison] = useState(true);
  const [loadingMeals, setLoadingMeals] = useState(true);
  const [loadingSchedule, setLoadingSchedule] = useState(true);
  const syncedComparisonNamesRef = useRef<Set<string>>(new Set());
  const deletingComparisonIdsRef = useRef<Set<string>>(new Set());
  const migratedCategoriesRef = useRef<Set<string>>(new Set());
  const gbpRate = useLiveGbpRate(settings?.gbpToInrRate);

  useEffect(() => {
    if (!uid) return;

    getSettings(uid).then((s) => {
      setSettings(s);
      if (s?.gbpToInrRate) {
        setStoredGbpRate(s.gbpToInrRate);
      }
    });

    const unsubKitchen = subscribeKitchenItems(
      uid,
      (rows) => {
        setKitchenItems(rows);
        setLoadingKitchen(false);
      },
      (err) => {
        console.error("Failed to load kitchen items:", err);
        setLoadingKitchen(false);
      },
    );

    const unsubShopping = subscribeShoppingItems(
      uid,
      (rows) => {
        setShoppingItems(rows);
      },
      (err) => {
        console.error("Failed to load shopping items:", err);
      },
    );

    const unsubComparison = subscribePriceComparisons(
      uid,
      (rows) => {
        setComparisonItems(rows);
        setLoadingComparison(false);
      },
      (err) => {
        console.error("Failed to load price comparisons:", err);
        setLoadingComparison(false);
      },
    );

    const unsubMeals = subscribeMealVarieties(
      uid,
      (rows) => {
        setMealVarieties(rows);
        setLoadingMeals(false);
      },
      (err) => {
        console.error("Failed to load meal varieties:", err);
        setLoadingMeals(false);
      },
    );

    const unsubSchedule = subscribeKitchenSchedule(
      uid,
      (rows) => {
        setKitchenSchedule(rows);
        setLoadingSchedule(false);
      },
      (err) => {
        console.error("Failed to load kitchen schedule:", err);
        setLoadingSchedule(false);
      },
    );

    return () => {
      unsubKitchen();
      unsubShopping();
      unsubComparison();
      unsubMeals();
      unsubSchedule();
    };
  }, [uid]);

  // Automatically sync Kitchen Inventory <-> UK vs India Prices:
  // 1. Add missing kitchen items to UK vs India Prices
  // 2. Remove items from UK vs India Prices that are no longer in Kitchen Inventory
  useEffect(() => {
    if (!uid || loadingKitchen || loadingComparison) return;

    const kitchenNames = new Set(
      kitchenItems.map((k) => (k.name || "").trim().toLowerCase()).filter(Boolean),
    );
    const existingComparisonNames = new Set(
      comparisonItems.map((c) => (c.name || "").trim().toLowerCase()).filter(Boolean),
    );

    const missingItems = kitchenItems.filter((k) => {
      const normalized = (k.name || "").trim().toLowerCase();
      return (
        normalized.length > 0 &&
        !existingComparisonNames.has(normalized) &&
        !syncedComparisonNamesRef.current.has(normalized)
      );
    });

    if (missingItems.length > 0) {
      for (const item of missingItems) {
        syncedComparisonNamesRef.current.add((item.name || "").trim().toLowerCase());
      }

      Promise.all(
        missingItems.map((item) =>
          addPriceComparisonItem(uid, {
            name: (item.name || "").trim(),
            category: item.category || "Groceries",
            quantity: item.quantity || 1,
            unit: item.unit || "pcs",
            ukPriceGbp: item.estimatedPrice || 0,
            indiaPriceInr: 0,
          }),
        ),
      ).catch((err) => {
        console.error("Failed to sync kitchen items to price comparison:", err);
      });
    }

    // Remove items from UK vs India Prices that are not in Kitchen Inventory
    const extraComparisonItems = comparisonItems.filter((c) => {
      const normalized = (c.name || "").trim().toLowerCase();
      return (
        !kitchenNames.has(normalized) &&
        !deletingComparisonIdsRef.current.has(c.id)
      );
    });

    if (extraComparisonItems.length > 0) {
      for (const item of extraComparisonItems) {
        deletingComparisonIdsRef.current.add(item.id);
        syncedComparisonNamesRef.current.delete((item.name || "").trim().toLowerCase());
      }

      Promise.all(
        extraComparisonItems.map((item) => deletePriceComparisonItem(uid, item.id)),
      ).catch((err) => {
        console.error("Failed to remove deleted kitchen items from price comparison:", err);
      });
    }

    // Auto-categorize existing items into their respective categories
    // (Skip items where the user has manually edited & saved the category)
    const kitchenToUpdate = kitchenItems.filter((k) => {
      if (k.manualCategory) return false;
      if (migratedCategoriesRef.current.has(`k:${k.id}`)) return false;
      const shouldAutoDetect =
        !k.category ||
        k.category === "Groceries" ||
        k.category === "Vegetables & Fruits" ||
        k.category === "Fruits"; // Allow Dates -> Dry Fruits migration if not manually edited
      if (!shouldAutoDetect) return false;
      const detected = detectItemCategory(k.name);
      return Boolean(detected && detected !== k.category);
    });

    if (kitchenToUpdate.length > 0) {
      for (const k of kitchenToUpdate) {
        migratedCategoriesRef.current.add(`k:${k.id}`);
      }
      Promise.all(
        kitchenToUpdate.map((k) => {
          const detected = detectItemCategory(k.name)!;
          return updateKitchenItem(uid, k.id, { category: detected });
        }),
      ).catch((err) => {
        console.error("Failed to auto-categorize kitchen items:", err);
      });
    }

    const comparisonToUpdate = comparisonItems.filter((c) => {
      if (c.manualCategory) return false;
      if (migratedCategoriesRef.current.has(`c:${c.id}`)) return false;
      const shouldAutoDetect =
        !c.category ||
        c.category === "Groceries" ||
        c.category === "Vegetables & Fruits" ||
        c.category === "Fruits";
      if (!shouldAutoDetect) return false;
      const detected = detectItemCategory(c.name);
      return Boolean(detected && detected !== c.category);
    });

    if (comparisonToUpdate.length > 0) {
      for (const c of comparisonToUpdate) {
        migratedCategoriesRef.current.add(`c:${c.id}`);
      }
      Promise.all(
        comparisonToUpdate.map((c) => {
          const detected = detectItemCategory(c.name)!;
          return updatePriceComparisonItem(uid, c.id, { category: detected });
        }),
      ).catch((err) => {
        console.error("Failed to auto-categorize price comparison items:", err);
      });
    }
  }, [uid, kitchenItems, comparisonItems, loadingKitchen, loadingComparison]);

  if (!uid) return null;

  const lowStockCount = kitchenItems.filter((i) => (i.remainingPercent ?? 0) < 20).length;

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-3xl font-bold tracking-tight">Kitchen &amp; Price Compare</h1>
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <ChefHat className="w-5 h-5" />
            </div>
          </div>
          <p className="text-zinc-500 mt-1 text-sm">
            Track remaining kitchen stock (auto-adds below 20% to Shopping List) and compare UK vs India grocery prices.
          </p>
        </div>
      </div>

      {/* Sub-sections */}
      <Tabs defaultValue="inventory" className="space-y-6">
        <TabsList className="grid w-full sm:w-auto sm:inline-grid grid-cols-2 sm:grid-cols-4 h-auto sm:h-10 gap-1 p-1">
          <TabsTrigger value="inventory" className="flex items-center gap-2 text-xs sm:text-sm">
            <Package className="w-4 h-4" />
            <span>Kitchen Inventory</span>
            {lowStockCount > 0 && (
              <span className="ml-1 px-1.5 py-0.2 text-[10px] font-bold rounded-full bg-red-500 text-white">
                {lowStockCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="comparison" className="flex items-center gap-2 text-xs sm:text-sm">
            <Scale className="w-4 h-4" />
            <span>UK vs India Prices</span>
          </TabsTrigger>
          <TabsTrigger value="meals" className="flex items-center gap-2 text-xs sm:text-sm">
            <UtensilsCrossed className="w-4 h-4" />
            <span>Meal Varieties</span>
          </TabsTrigger>
          <TabsTrigger value="schedule" className="flex items-center gap-2 text-xs sm:text-sm">
            <CalendarDays className="w-4 h-4" />
            <span>Kitchen Schedule</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="inventory" className="mt-0">
          <KitchenInventoryTab
            uid={uid}
            kitchenItems={kitchenItems}
            shoppingItems={shoppingItems}
            comparisonItems={comparisonItems}
            loading={loadingKitchen}
          />
        </TabsContent>

        <TabsContent value="comparison" className="mt-0">
          <PriceComparisonTab
            uid={uid}
            items={comparisonItems}
            gbpRate={gbpRate}
            loading={loadingComparison}
          />
        </TabsContent>

        <TabsContent value="meals" className="mt-0">
          <MealVarietiesTab
            uid={uid}
            mealVarieties={mealVarieties}
            loading={loadingMeals}
          />
        </TabsContent>

        <TabsContent value="schedule" className="mt-0">
          <KitchenScheduleTab
            uid={uid}
            scheduleEntries={kitchenSchedule}
            mealVarieties={mealVarieties}
            loading={loadingSchedule}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
