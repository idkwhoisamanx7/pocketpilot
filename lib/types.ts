export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export type ExpenseCategory =
  | 'Food and Drinks'
  | 'Transportation'
  | 'Education'
  | 'Shopping'
  | 'Entertainment'
  | 'Accommodation'
  | 'Mobile and Internet'
  | 'Health'
  | 'Other';

export type IncomeCategory =
  | 'Monthly Pocket Money'
  | 'Family Support'
  | 'Scholarship'
  | 'Part-Time Earnings'
  | 'Other Income';

export type PaymentMethod =
  | 'UPI'
  | 'Cash'
  | 'Debit Card'
  | 'Credit Card'
  | 'Net Banking'
  | 'Wallet';

export interface AlertThresholds {
  warning: number; // default 70
  critical: number; // default 90
  exceeded: number; // default 100
  dailyLimit: number; // e.g., 500
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  avatar_url?: string;
  monthly_income: number;
  monthly_budget: number;
  savings_target: number;
  currency: CurrencyCode;
  onboarding_completed: boolean;
  alert_thresholds: AlertThresholds;
  notifications_enabled: boolean;
  theme: 'dark' | 'light';
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  quantity?: number;
  unit_price?: number;
  type: 'expense' | 'income';
  category: ExpenseCategory | IncomeCategory;
  payment_method: PaymentMethod;
  description?: string;
  transaction_date: string; // YYYY-MM-DD
  created_at: string;
}

export interface CategoryBudget {
  id: string;
  user_id: string;
  category: ExpenseCategory;
  budget_amount: number;
  month: number; // 1-12
  year: number;
}

export interface SavingsGoal {
  id: string;
  user_id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  target_date: string; // YYYY-MM-DD
  created_at: string;
}

export type NotificationSeverity = 'info' | 'warning' | 'danger' | 'success';

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: NotificationSeverity;
  is_read: boolean;
  created_at: string;
}

export type AppTab =
  | 'overview'
  | 'expenses'
  | 'income'
  | 'budgets'
  | 'reports'
  | 'insights'
  | 'goals'
  | 'rewards'
  | 'settings';

export interface CategoryMeta {
  name: ExpenseCategory;
  shortName: string;
  color: string;
  bgTint: string;
  textTint: string;
}

export const EXPENSE_CATEGORIES: CategoryMeta[] = [
  {
    name: 'Food and Drinks',
    shortName: 'Food',
    color: '#14B8A6',
    bgTint: 'bg-teal-500/12',
    textTint: 'text-teal-600 dark:text-teal-400',
  },
  {
    name: 'Transportation',
    shortName: 'Transport',
    color: '#38BDF8',
    bgTint: 'bg-sky-500/12',
    textTint: 'text-sky-600 dark:text-sky-400',
  },
  {
    name: 'Education',
    shortName: 'Education',
    color: '#34D399',
    bgTint: 'bg-emerald-500/12',
    textTint: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    name: 'Shopping',
    shortName: 'Shopping',
    color: '#F97316',
    bgTint: 'bg-orange-500/12',
    textTint: 'text-orange-600 dark:text-orange-400',
  },
  {
    name: 'Entertainment',
    shortName: 'Entertainment',
    color: '#EAB308',
    bgTint: 'bg-yellow-500/12',
    textTint: 'text-yellow-700 dark:text-yellow-400',
  },
  {
    name: 'Accommodation',
    shortName: 'Hostel / Rent',
    color: '#60A5FA',
    bgTint: 'bg-blue-500/12',
    textTint: 'text-blue-600 dark:text-blue-400',
  },
  {
    name: 'Mobile and Internet',
    shortName: 'Mobile & Net',
    color: '#22D3EE',
    bgTint: 'bg-cyan-500/12',
    textTint: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    name: 'Health',
    shortName: 'Health',
    color: '#FB7185',
    bgTint: 'bg-rose-500/12',
    textTint: 'text-rose-600 dark:text-rose-400',
  },
  {
    name: 'Other',
    shortName: 'Other',
    color: '#94A3B8',
    bgTint: 'bg-slate-500/12',
    textTint: 'text-slate-600 dark:text-slate-400',
  },
];

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'Monthly Pocket Money',
  'Family Support',
  'Scholarship',
  'Part-Time Earnings',
  'Other Income',
];

export const PAYMENT_METHODS: PaymentMethod[] = [
  'UPI',
  'Cash',
  'Debit Card',
  'Credit Card',
  'Net Banking',
  'Wallet',
];

export const CURRENCY_CONFIG: Record<
  CurrencyCode,
  { symbol: string; locale: string; label: string }
> = {
  INR: { symbol: '₹', locale: 'en-IN', label: 'Indian Rupee (₹)' },
  USD: { symbol: '$', locale: 'en-US', label: 'US Dollar ($)' },
  EUR: { symbol: '€', locale: 'de-DE', label: 'Euro (€)' },
  GBP: { symbol: '£', locale: 'en-GB', label: 'British Pound (£)' },
};

export interface AIInsightItem {
  title: string;
  observation: string;
  action: string;
  impact: 'high' | 'medium' | 'low';
  category?: string;
}

export interface AIInsightsPayload {
  source: 'gemini' | 'rule-based';
  generatedAt: string;
  summary: string;
  insights: AIInsightItem[];
  savingsOpportunityAmount: number;
}

export type PayoutMethod = 'bank_transfer' | 'upi';

export interface RewardClaim {
  id: string; // deterministic: `${user_id}_${reward_date}`
  user_id: string;
  reward_date: string; // YYYY-MM-DD
  daily_target: number;
  spent_amount: number;
  base_coins: number;
  streak_bonus: number;
  coins_earned: number;
  streak_day: number;
  claimed_at: string;
}

export type RedemptionStatus = 'processing' | 'completed';

export interface CoinRedemption {
  id: string;
  user_id: string;
  reference_id: string;
  coins_redeemed: number;
  cash_amount: number;
  currency: CurrencyCode;
  payout_method: PayoutMethod;
  account_holder_name: string;
  bank_name?: string;
  masked_account?: string; // e.g., ••••4821 (never stores raw full account number)
  ifsc_code?: string;
  upi_id?: string;
  status: RedemptionStatus;
  credited_to_income: boolean;
  created_at: string;
}

export const REWARD_RULES = {
  BASE_DAILY_COINS: 50,
  STREAK_BONUS_STEP: 10,
  MAX_STREAK_BONUS: 50,
  MIN_REDEEM_COINS: 500,
  COINS_PER_UNIT: 10, // 10 Coins = 1 unit of currency (e.g. 500 Coins = ₹50)
  REDEEM_STEP_COINS: 100,
} as const;
