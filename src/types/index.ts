export type Role = "user" | "admin";

export interface UserProfile {
  uid: string;
  username: string;
  email: string;
  displayName: string;
  photoURL?: string | null | undefined;
  photoPublicId?: string | null | undefined;
  phoneNumber?: string | null | undefined;
  role: Role;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
  lastLoginAt?: string | undefined;
  disabled?: boolean | undefined;
}

export type PaymentMode = "cash" | "card";

export interface UserSettings {
  monthlyHoursTarget: number;
  monthlyEarningsTarget: number;
  monthlyGoalStartDate?: string | null | undefined; // YYYY-MM-DD when goal was set/updated
  monthlyGoalUpdatedAt?: string | null | undefined; // ISO timestamp when goal was set/updated
  preferredPaymentMode: PaymentMode;
  preferredBank: string;
  banks: string[];
  savingsPinHash?: string | null | undefined;
  last80PercentNotificationMonth?: string | null | undefined;
  bankBalance?: number;
  gbpToInrRate?: number;
}

export interface WorkSession {
  id: string;
  companyName: string;
  workDate: string; // YYYY-MM-DD
  checkIn: string; // HH:mm
  checkOut: string; // HH:mm
  breakMinutes: number;
  hourlyRate: number;
  workedMinutes: number;
  workedHours: number;
  earnings: number;
  notes?: string | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
}

export type ExpenseCategory =
  | "Indian Store"
  | "Indian store"
  | "Food"
  | "Supermarkets"
  | "Chicken"
  | "Transport"
  | "Rent"
  | "Bills"
  | "Shopping"
  | "Entertainment"
  | "Subscriptions"
  | "Other";

export interface ShoppingExpenseItem {
  id?: string;
  name: string;
  quantity: number;
  unit?: string;
  price: number; // Unit price in GBP
  total: number; // Total price in GBP
}

export interface Expense {
  id: string;
  purpose: string;
  amount: number;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  paymentMode: PaymentMode;
  bankName?: string | undefined;
  notes?: string | undefined;
  items?: ShoppingExpenseItem[] | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
}

export interface UpcomingPayment {
  id: string;
  payerName: string;
  amount: number;
  dueDate: string;
  category: string;
  status: "pending" | "paid";
  notes?: string | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
}

export interface IncomingPayment {
  id: string;
  payerName: string;
  amount: number;
  expectedDate: string;
  status: "expected" | "received";
  notes?: string | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
}

export interface Saving {
  id: string;
  name: string;
  accountType: "cash" | "bank";
  accountName: string;
  amount: number;
  currency?: "GBP" | "INR" | undefined;
  amountInr?: number | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
}

export interface ShoppingItem {
  id: string;
  name: string;
  estimatedPrice: number; // Price per unit in GBP
  quantity: number;
  unit?: string | undefined; // pcs, kg, pack, etc.
  category?: string | undefined; // Groceries, Indian Store, etc.
  store?: string | undefined;
  isBought: boolean;
  notes?: string | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
}

export interface DailyReport {
  date: string;
  income: number;
  expenses: number;
  net: number;
}

export interface MonthlyReport {
  month: string;
  income: number;
  expenses: number;
  net: number;
  workedHours: number;
  sessions: number;
  averageDailyIncome: number;
  averageDailyExpenses: number;
  highestEarningDay: DailyReport | null;
  highestSpendingDay: DailyReport | null;
}

export interface DashboardSummary {
  todayEarnings: number;
  monthlyEarnings: number;
  monthlyExpenses: number;
  monthlyBalance: number;
  monthlyHours: number;
  totalSavings: number;
  projectedBalance: number;
}

export type TaskPriority = "low" | "medium" | "high";

export type TaskCategory = 
  | "General"
  | "Work"
  | "Personal"
  | "Bills & Payments"
  | "Shopping"
  | "Study"
  | "Health"
  | "Urgent";

export interface TodoTask {
  id: string;
  title: string;
  description?: string | undefined;
  dueDate: string; // YYYY-MM-DD
  dueTime?: string | undefined; // HH:mm
  startTime?: string | undefined; // HH:mm
  endTime?: string | undefined; // HH:mm
  timeSlotId?: string | undefined;
  timeSlotLabel?: string | undefined;
  actualHours?: number | undefined; // Time taken entered by user when completing task
  priority: TaskPriority;
  category: string;
  status: "scheduled" | "completed";
  completedAt?: string | undefined;
  completionNotes?: string | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
}

export type DayOfWeek =
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday"
  | "Sunday";

export interface TimeSlot {
  id: string;
  start: string; // "HH:mm" (24h)
  end: string;   // "HH:mm" (24h)
}

export type WeeklyAvailability = Record<DayOfWeek, TimeSlot[]>;

export interface KitchenItem {
  id: string;
  name: string;
  category: string;
  manualCategory?: boolean | undefined;
  quantity: number;
  unit: string;
  remainingPercent: number; // 0 to 100
  estimatedPrice?: number | undefined; // Optional UK price in GBP for auto-adding to shopping list
  store?: string | undefined;
  notes?: string | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
}

export interface PriceComparisonItem {
  id: string;
  name: string;
  category: string;
  manualCategory?: boolean | undefined;
  quantity: number;
  unit: string;
  ukPriceGbp: number; // Price in UK (£) for this quantity
  indiaPriceInr: number; // Price in India (₹) for the same quantity (0 if not yet entered)
  notes?: string | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
}

export interface DailyHourLog {
  id: string; // YYYY-MM-DD
  date: string; // YYYY-MM-DD
  sleptHours?: number | undefined; // Defaults to 7h/day when unset
  kitchenHours?: number | undefined; // Defaults to 0h/day when unset
  gymHours?: number | undefined; // Defaults to 0h/day when unset
  wastedHours?: number | undefined; // Manual override; otherwise untracked hours become wasted at end of day
  notes?: string | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
}

export type MealType = "breakfast" | "lunch" | "dinner" | "snacks";

export interface MealVariety {
  id: string;
  name: string;
  mealType: MealType;
  imageUrl?: string | undefined;
  imageZoom?: number | undefined;
  imagePosX?: number | undefined;
  imagePosY?: number | undefined;
  imageEnhanced?: boolean | undefined;
  prepTimeMinutes?: number | undefined;
  ingredients?: string | undefined;
  notes?: string | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
}

export interface KitchenScheduleEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  mealType: MealType;
  dishName: string;
  imageUrl?: string | undefined;
  mealVarietyId?: string | undefined;
  notes?: string | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
}

