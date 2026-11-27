import type { KitchenItem, PriceComparisonItem } from "@/types";
import {
  createDocument,
  deleteDocument,
  subscribeCollection,
  getCollection,
  updateDocument,
} from "./collectionService";

const KITCHEN_COLLECTION = "kitchenItems";
const COMPARISON_COLLECTION = "priceComparisons";

export type KitchenItemInput = Omit<KitchenItem, "id" | "createdAt" | "updatedAt">;
export type PriceComparisonInput = Omit<PriceComparisonItem, "id" | "createdAt" | "updatedAt">;

// --- Kitchen Inventory ---

export function subscribeKitchenItems(
  uid: string,
  onData: (rows: KitchenItem[]) => void,
  onError: (error: unknown) => void,
): () => void {
  return subscribeCollection<KitchenItem>(uid, KITCHEN_COLLECTION, onData, onError);
}

export function getKitchenItems(uid: string): Promise<KitchenItem[]> {
  return getCollection<KitchenItem>(uid, KITCHEN_COLLECTION);
}

export const addKitchenItem = (uid: string, input: KitchenItemInput) =>
  createDocument(uid, KITCHEN_COLLECTION, input);

export const updateKitchenItem = (
  uid: string,
  id: string,
  input: Partial<KitchenItemInput>,
) => updateDocument(uid, KITCHEN_COLLECTION, id, input);

export const deleteKitchenItem = (uid: string, id: string) =>
  deleteDocument(uid, KITCHEN_COLLECTION, id);

// --- UK vs India Price Comparison ---

export function subscribePriceComparisons(
  uid: string,
  onData: (rows: PriceComparisonItem[]) => void,
  onError: (error: unknown) => void,
): () => void {
  return subscribeCollection<PriceComparisonItem>(uid, COMPARISON_COLLECTION, onData, onError);
}

export function getPriceComparisons(uid: string): Promise<PriceComparisonItem[]> {
  return getCollection<PriceComparisonItem>(uid, COMPARISON_COLLECTION);
}

export const addPriceComparisonItem = (uid: string, input: PriceComparisonInput) =>
  createDocument(uid, COMPARISON_COLLECTION, input);

export const updatePriceComparisonItem = (
  uid: string,
  id: string,
  input: Partial<PriceComparisonInput>,
) => updateDocument(uid, COMPARISON_COLLECTION, id, input);

export const deletePriceComparisonItem = (uid: string, id: string) =>
  deleteDocument(uid, COMPARISON_COLLECTION, id);

// --- Helper calculations ---

export type VariationTier = "small" | "medium" | "high" | "pending";

export interface PriceComparisonStats {
  ukPriceInr: number;
  indiaPriceGbp: number;
  diffInr: number;
  diffGbp: number;
  variationPercent: number;
  absVariation: number;
  tier: VariationTier;
}

/**
 * Compute UK vs India price difference and percentage variation using live GBP->INR rate.
 * - Small variation: <= 25%
 * - Medium variation: > 25% and <= 75%
 * - High variation: > 75%
 */
export function computePriceComparison(
  ukPriceGbp: number,
  indiaPriceInr: number,
  gbpToInrRate: number,
): PriceComparisonStats {
  const ukPriceInr = Math.round(ukPriceGbp * gbpToInrRate * 100) / 100;
  const indiaPriceGbp =
    gbpToInrRate > 0 ? Math.round((indiaPriceInr / gbpToInrRate) * 100) / 100 : 0;

  if (!ukPriceGbp || ukPriceGbp <= 0 || !indiaPriceInr || indiaPriceInr <= 0) {
    return {
      ukPriceInr,
      indiaPriceGbp,
      diffInr: 0,
      diffGbp: 0,
      variationPercent: 0,
      absVariation: 0,
      tier: "pending",
    };
  }

  const diffInr = Math.round((ukPriceInr - indiaPriceInr) * 100) / 100;
  const diffGbp = Math.round((ukPriceGbp - indiaPriceGbp) * 100) / 100;
  const variationPercent = Math.round(((ukPriceInr - indiaPriceInr) / indiaPriceInr) * 1000) / 10;
  const absVariation = Math.abs(variationPercent);

  let tier: VariationTier = "small";
  if (absVariation > 75) {
    tier = "high";
  } else if (absVariation > 25) {
    tier = "medium";
  }

  return {
    ukPriceInr,
    indiaPriceGbp,
    diffInr,
    diffGbp,
    variationPercent,
    absVariation,
    tier,
  };
}
