import type { ShoppingItem } from "@/types";
import {
  createDocument,
  deleteDocument,
  subscribeCollection,
  getCollection,
  updateDocument,
} from "./collectionService";

const NAME = "shoppingList";

export const SHOPPING_CATEGORIES = [
  "Indian Store",
  "Groceries",
  "Vegetables",
  "Fruits",
  "Dairy & Eggs",
  "Bakery",
  "Meat & Seafood",
  "Snacks & Drinks",
  "Household & Cleaning",
  "Personal Care",
  "Other",
] as const;

const NON_PRODUCE_MODIFIERS = [
  "pickle",
  "juice",
  "jam",
  "oil",
  "powder",
  "masala",
  "sauce",
  "paste",
  "chips",
  "atta",
  "flour",
  "dal",
  "rice",
  "tea",
  "coffee",
  "biscuit",
  "cookie",
  "ice cream",
];

const VEGETABLE_KEYWORDS = [
  "vegetable",
  "vegetables",
  "okra",
  "bhindi",
  "bendakai",
  "bendakaya",
  "tindora",
  "dondakai",
  "dondakaya",
  "drumstick",
  "mulakkada",
  "tomato",
  "tomatoes",
  "onion",
  "onions",
  "potato",
  "potatoes",
  "aloo",
  "carrot",
  "carrots",
  "spinach",
  "palak",
  "brinjal",
  "eggplant",
  "aubergine",
  "vankaya",
  "cabbage",
  "cauliflower",
  "gobi",
  "peas",
  "matar",
  "beans",
  "green beans",
  "french beans",
  "broad beans",
  "capsicum",
  "bell pepper",
  "pepper",
  "cucumber",
  "courgette",
  "zucchini",
  "radish",
  "mooli",
  "beetroot",
  "garlic",
  "ginger",
  "chilli",
  "chili",
  "chillies",
  "coriander",
  "cilantro",
  "curry leaves",
  "mint",
  "pudina",
  "methi",
  "fenugreek",
  "broccoli",
  "mushroom",
  "mushrooms",
  "pumpkin",
  "bottle gourd",
  "lauki",
  "sorakaya",
  "bitter gourd",
  "karela",
  "kakarakaya",
  "ridge gourd",
  "beerakaya",
  "turai",
  "snake gourd",
  "potlakaya",
  "ash gourd",
  "ivy gourd",
  "yam",
  "sweet potato",
  "corn",
  "sweetcorn",
  "lettuce",
  "celery",
  "leek",
  "leeks",
  "spring onion",
  "scallion",
  "asparagus",
  "kale",
  "parsnip",
  "turnip",
  "plantain",
  "raw banana",
  "tamarind",
];

const FRUIT_KEYWORDS = [
  "fruit",
  "fruits",
  "apple",
  "apples",
  "banana",
  "bananas",
  "mango",
  "mangoes",
  "orange",
  "oranges",
  "mandarin",
  "clementine",
  "tangerine",
  "grape",
  "grapes",
  "strawberry",
  "strawberries",
  "blueberry",
  "blueberries",
  "raspberry",
  "raspberries",
  "blackberry",
  "blackberries",
  "watermelon",
  "melon",
  "muskmelon",
  "papaya",
  "pineapple",
  "pomegranate",
  "guava",
  "kiwi",
  "pear",
  "pears",
  "peach",
  "peaches",
  "plum",
  "plums",
  "lemon",
  "lemons",
  "lime",
  "limes",
  "avocado",
  "avocados",
  "cherry",
  "cherries",
  "fig",
  "figs",
  "lychee",
  "custard apple",
  "sitaphal",
  "sapota",
  "chikoo",
  "amla",
  "gooseberry",
  "jackfruit",
  "dragon fruit",
  "passion fruit",
  "apricot",
  "nectarine",
  "grapefruit",
  "dates",
  "berry",
  "berries",
];

/**
 * Automatically detect whether an item name is a Vegetable or Fruit.
 */
export function detectProduceCategory(
  name: string,
): "Vegetables" | "Fruits" | null {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return null;

  // Skip processed items like "Amla pickle", "Mango juice", "Garlic powder"
  if (NON_PRODUCE_MODIFIERS.some((mod) => normalized.includes(mod))) {
    return null;
  }

  const matchesKeyword = (keywords: string[]) =>
    keywords.some((kw) => {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`\\b${escaped}\\b`, "i").test(normalized);
    });

  if (matchesKeyword(VEGETABLE_KEYWORDS)) return "Vegetables";
  if (matchesKeyword(FRUIT_KEYWORDS)) return "Fruits";
  return null;
}

export const SHOPPING_UNITS = [
  "pcs",
  "kg",
  "g",
  "pack",
  "bottle",
  "can",
  "box",
  "bunch",
  "litres",
] as const;

export type ShoppingItemInput = Omit<ShoppingItem, "id" | "createdAt" | "updatedAt">;

export function subscribeShoppingItems(
  uid: string,
  onData: (rows: ShoppingItem[]) => void,
  onError: (error: unknown) => void,
): () => void {
  return subscribeCollection<ShoppingItem>(uid, NAME, onData, onError);
}

export function getShoppingItems(uid: string): Promise<ShoppingItem[]> {
  return getCollection<ShoppingItem>(uid, NAME);
}

export const addShoppingItem = (uid: string, input: ShoppingItemInput) =>
  createDocument(uid, NAME, input);

export const updateShoppingItem = (
  uid: string,
  id: string,
  input: Partial<ShoppingItemInput>,
) => updateDocument(uid, NAME, id, input);

export const deleteShoppingItem = (uid: string, id: string) =>
  deleteDocument(uid, NAME, id);
