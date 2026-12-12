import { toISODate } from './finance-engine';
import type {
  AppNotification,
  CategoryBudget,
  CoinRedemption,
  RewardClaim,
  SavingsGoal,
  Transaction,
  UserProfile,
} from './types';

function daysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toISODate(d);
}

function monthDay(monthsAgo: number, day: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
  const maxD = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const safeDay =
    monthsAgo === 0 ? Math.min(day, now.getDate()) : Math.min(day, maxD);
  return toISODate(new Date(target.getFullYear(), target.getMonth(), safeDay));
}

export const DEMO_USER_ID = 'demo-student-pocketpilot';

export function createDemoProfile(): UserProfile {
  return {
    id: DEMO_USER_ID,
    full_name: 'Ananya Sharma',
    email: 'ananya.demo@pocketpilot.app',
    monthly_income: 12000,
    monthly_budget: 8500,
    savings_target: 3500,
    currency: 'INR',
    onboarding_completed: true,
    alert_thresholds: {
      warning: 70,
      critical: 90,
      exceeded: 100,
      dailyLimit: 650,
    },
    notifications_enabled: true,
    theme: 'dark',
    created_at: new Date().toISOString(),
  };
}

export function createDemoTransactions(): Transaction[] {
  const nowIso = new Date().toISOString();
  const items: Array<Omit<Transaction, 'id' | 'user_id' | 'created_at'>> = [
    // Current month income
    {
      title: 'Monthly Pocket Money from Parents',
      amount: 9500,
      type: 'income',
      category: 'Monthly Pocket Money',
      payment_method: 'UPI',
      description: 'Monthly allowance for hostel, meals, and commute',
      transaction_date: monthDay(0, 1),
    },
    {
      title: 'Campus Design Club Freelance Poster',
      amount: 2500,
      type: 'income',
      category: 'Part-Time Earnings',
      payment_method: 'UPI',
      description: 'Tech fest social media banner pack',
      transaction_date: monthDay(0, 5),
    },
    // Current month expenses (spaced across recent days)
    {
      title: 'Hostel Mess Fee Contribution',
      amount: 1800,
      type: 'expense',
      category: 'Accommodation',
      payment_method: 'Net Banking',
      description: 'Monthly mess utility & laundry add-on',
      transaction_date: monthDay(0, 2),
    },
    {
      title: 'Jio Prepaid 5G Recharge',
      amount: 349,
      type: 'expense',
      category: 'Mobile and Internet',
      payment_method: 'UPI',
      description: '28-day unlimited 5G student plan',
      transaction_date: monthDay(0, 3),
    },
    {
      title: 'Data Structures & Algorithms Textbook',
      amount: 640,
      type: 'expense',
      category: 'Education',
      payment_method: 'Debit Card',
      description: 'Semester reference book & lab manual',
      transaction_date: monthDay(0, 4),
    },
    {
      title: 'Metro Card Top-Up',
      amount: 500,
      type: 'expense',
      category: 'Transportation',
      payment_method: 'UPI',
      description: 'Daily campus & coaching commute',
      transaction_date: monthDay(0, 5),
    },
    {
      title: 'Campus Canteen Lunch & Cold Coffee',
      amount: 165,
      type: 'expense',
      category: 'Food and Drinks',
      payment_method: 'UPI',
      description: 'Masala dosa and iced coffee with lab group',
      transaction_date: daysAgo(6),
    },
    {
      title: 'Zomato Late-Night Pizza Split',
      amount: 380,
      type: 'expense',
      category: 'Food and Drinks',
      payment_method: 'UPI',
      description: 'Hackathon prep dinner with roommates',
      transaction_date: daysAgo(5),
    },
    {
      title: 'Auto Rickshaw to Tech Park',
      amount: 140,
      type: 'expense',
      category: 'Transportation',
      payment_method: 'Cash',
      description: 'Shared auto for workshop',
      transaction_date: daysAgo(5),
    },
    {
      title: 'Spotify Student + Movie Night Ticket',
      amount: 349,
      type: 'expense',
      category: 'Entertainment',
      payment_method: 'UPI',
      description: 'Weekend multiplex ticket & monthly music',
      transaction_date: daysAgo(4),
    },
    {
      title: 'Stationery, Printouts & Spiral Binding',
      amount: 210,
      type: 'expense',
      category: 'Education',
      payment_method: 'Cash',
      description: 'Project report color prints',
      transaction_date: daysAgo(3),
    },
    {
      title: 'Myntra Sneakers Flash Sale',
      amount: 1299,
      type: 'expense',
      category: 'Shopping',
      payment_method: 'Debit Card',
      description: 'Everyday walking shoes for campus',
      transaction_date: daysAgo(3),
    },
    {
      title: 'Chai Point & Samosa Break',
      amount: 120,
      type: 'expense',
      category: 'Food and Drinks',
      payment_method: 'UPI',
      description: 'Evening study break',
      transaction_date: daysAgo(2),
    },
    {
      title: 'Pharmacy Vitamins & Cold Meds',
      amount: 235,
      type: 'expense',
      category: 'Health',
      payment_method: 'UPI',
      description: 'Vitamin C and throat lozenges',
      transaction_date: daysAgo(2),
    },
    {
      title: 'South Indian Thali & Fresh Lime',
      amount: 240,
      type: 'expense',
      category: 'Food and Drinks',
      payment_method: 'UPI',
      description: 'Lunch near library block',
      transaction_date: daysAgo(1),
    },
    {
      title: 'Rapido Bike to Railway Station',
      amount: 95,
      type: 'expense',
      category: 'Transportation',
      payment_method: 'UPI',
      description: 'Quick commute',
      transaction_date: daysAgo(1),
    },
    {
      title: 'Third Wave Coffee Study Session',
      amount: 290,
      type: 'expense',
      category: 'Food and Drinks',
      payment_method: 'UPI',
      description: 'Iced Americano & sandwich while coding',
      transaction_date: daysAgo(0),
    },

    // Previous month (1 month ago) for MoM comparisons & charts
    {
      title: 'Monthly Pocket Money from Parents',
      amount: 9500,
      type: 'income',
      category: 'Monthly Pocket Money',
      payment_method: 'UPI',
      transaction_date: monthDay(1, 1),
    },
    {
      title: 'Merit Semester Stipend',
      amount: 2000,
      type: 'income',
      category: 'Scholarship',
      payment_method: 'Net Banking',
      transaction_date: monthDay(1, 10),
    },
    {
      title: 'Hostel Mess Utility Add-on',
      amount: 1800,
      type: 'expense',
      category: 'Accommodation',
      payment_method: 'Net Banking',
      transaction_date: monthDay(1, 2),
    },
    {
      title: 'Food & Cafe Outings',
      amount: 1450,
      type: 'expense',
      category: 'Food and Drinks',
      payment_method: 'UPI',
      transaction_date: monthDay(1, 9),
    },
    {
      title: 'Metro & Local Bus Pass',
      amount: 680,
      type: 'expense',
      category: 'Transportation',
      payment_method: 'UPI',
      transaction_date: monthDay(1, 11),
    },
    {
      title: 'Online Course Bundle',
      amount: 799,
      type: 'expense',
      category: 'Education',
      payment_method: 'Debit Card',
      transaction_date: monthDay(1, 15),
    },
    {
      title: 'Campus Hoodie & Tote',
      amount: 850,
      type: 'expense',
      category: 'Shopping',
      payment_method: 'UPI',
      transaction_date: monthDay(1, 19),
    },
    {
      title: 'Mobile Recharge & Cloud Storage',
      amount: 420,
      type: 'expense',
      category: 'Mobile and Internet',
      payment_method: 'UPI',
      transaction_date: monthDay(1, 22),
    },
    {
      title: 'Bowling & Snacks with Friends',
      amount: 620,
      type: 'expense',
      category: 'Entertainment',
      payment_method: 'UPI',
      transaction_date: monthDay(1, 25),
    },

    // 2 months ago for multi-month trend lines
    {
      title: 'Monthly Pocket Money',
      amount: 10000,
      type: 'income',
      category: 'Monthly Pocket Money',
      payment_method: 'UPI',
      transaction_date: monthDay(2, 1),
    },
    {
      title: 'Hostel & Food Essentials',
      amount: 3400,
      type: 'expense',
      category: 'Food and Drinks',
      payment_method: 'UPI',
      transaction_date: monthDay(2, 8),
    },
    {
      title: 'Lab Kit & Textbooks',
      amount: 1350,
      type: 'expense',
      category: 'Education',
      payment_method: 'Debit Card',
      transaction_date: monthDay(2, 14),
    },
    {
      title: 'Commute & Weekend Travel',
      amount: 1120,
      type: 'expense',
      category: 'Transportation',
      payment_method: 'UPI',
      transaction_date: monthDay(2, 21),
    },
    {
      title: 'College Fest Pass',
      amount: 550,
      type: 'expense',
      category: 'Entertainment',
      payment_method: 'UPI',
      transaction_date: monthDay(2, 26),
    },
  ];

  return items.map((item, idx) => ({
    ...item,
    id: `demo-tx-${idx + 1}`,
    user_id: DEMO_USER_ID,
    created_at: nowIso,
  }));
}

export function createDemoBudgets(): CategoryBudget[] {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  const defaults: Array<{ category: CategoryBudget['category']; amount: number }> = [
    { category: 'Food and Drinks', amount: 1800 },
    { category: 'Transportation', amount: 900 },
    { category: 'Education', amount: 1200 },
    { category: 'Shopping', amount: 1200 },
    { category: 'Entertainment', amount: 600 },
    { category: 'Accommodation', amount: 2000 },
    { category: 'Mobile and Internet', amount: 500 },
    { category: 'Health', amount: 500 },
  ];

  return defaults.map((d, i) => ({
    id: `demo-budget-${i + 1}`,
    user_id: DEMO_USER_ID,
    category: d.category,
    budget_amount: d.amount,
    month,
    year,
  }));
}

export function createDemoGoals(): SavingsGoal[] {
  const now = new Date();
  const futureDate = (monthsAhead: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() + monthsAhead, 20);
    return toISODate(d);
  };

  return [
    {
      id: 'demo-goal-1',
      user_id: DEMO_USER_ID,
      title: 'Noise-Cancelling Study Headphones',
      target_amount: 8500,
      current_amount: 5400,
      target_date: futureDate(2),
      created_at: now.toISOString(),
    },
    {
      id: 'demo-goal-2',
      user_id: DEMO_USER_ID,
      title: 'Goa Semester-Break Trip Fund',
      target_amount: 15000,
      current_amount: 6200,
      target_date: futureDate(4),
      created_at: now.toISOString(),
    },
    {
      id: 'demo-goal-3',
      user_id: DEMO_USER_ID,
      title: 'Student Emergency Cushion',
      target_amount: 10000,
      current_amount: 7800,
      target_date: futureDate(3),
      created_at: now.toISOString(),
    },
  ];
}

export function createDemoNotifications(): AppNotification[] {
  const now = new Date();
  return [
    {
      id: 'demo-notif-1',
      user_id: DEMO_USER_ID,
      title: 'Shopping budget exceeded',
      message: 'You spent ₹1,299 out of your ₹1,200 Shopping limit this month (108%).',
      type: 'danger',
      is_read: false,
      created_at: new Date(now.getTime() - 1000 * 60 * 45).toISOString(),
    },
    {
      id: 'demo-notif-2',
      user_id: DEMO_USER_ID,
      title: 'Monthly budget reached 80%',
      message: 'You have used ₹6,812 of your ₹8,500 monthly budget. ₹1,688 remains for the rest of the month.',
      type: 'warning',
      is_read: false,
      created_at: new Date(now.getTime() - 1000 * 60 * 60 * 5).toISOString(),
    },
    {
      id: 'demo-notif-3',
      user_id: DEMO_USER_ID,
      title: 'Savings milestone reached',
      message: 'Your Student Emergency Cushion is now 78% funded — great consistency!',
      type: 'success',
      is_read: true,
      created_at: new Date(now.getTime() - 1000 * 60 * 60 * 24).toISOString(),
    },
  ];
}

export function createDemoRewardClaims(): RewardClaim[] {
  // Leaves today (daysAgo(0)) unclaimed so demo users can immediately click "Claim Today's Coins",
  // while starting with 570 available coins so Bank Account Redemption (>= 500 coins) is ready to test!
  const entries = [
    { daysBack: 11, spent: 280, streakDay: 1, bonus: 0 },
    { daysBack: 10, spent: 410, streakDay: 2, bonus: 10 },
    { daysBack: 9, spent: 190, streakDay: 3, bonus: 20 },
    { daysBack: 8, spent: 340, streakDay: 4, bonus: 30 },
    { daysBack: 7, spent: 510, streakDay: 5, bonus: 40 },
    { daysBack: 6, spent: 165, streakDay: 6, bonus: 50 },
    { daysBack: 5, spent: 520, streakDay: 7, bonus: 50 },
    { daysBack: 4, spent: 349, streakDay: 8, bonus: 50 },
    { daysBack: 2, spent: 355, streakDay: 1, bonus: 0 },
    { daysBack: 1, spent: 335, streakDay: 2, bonus: 10 },
  ];

  return entries.map((e) => {
    const rewardDate = daysAgo(e.daysBack);
    const claimedDate = new Date();
    claimedDate.setDate(claimedDate.getDate() - e.daysBack);
    return {
      id: `${DEMO_USER_ID}_${rewardDate}`,
      user_id: DEMO_USER_ID,
      reward_date: rewardDate,
      daily_target: 650,
      spent_amount: e.spent,
      base_coins: 50,
      streak_bonus: e.bonus,
      coins_earned: 50 + e.bonus,
      streak_day: e.streakDay,
      claimed_at: claimedDate.toISOString(),
    };
  });
}

export function createDemoCoinRedemptions(): CoinRedemption[] {
  const past = new Date();
  past.setDate(past.getDate() - 5);
  return [
    {
      id: 'demo-redeem-1',
      user_id: DEMO_USER_ID,
      reference_id: 'PP-PAY-482910',
      coins_redeemed: 200,
      cash_amount: 20,
      currency: 'INR',
      payout_method: 'upi',
      account_holder_name: 'Ananya Sharma',
      upi_id: 'ananya.sharma@okaxis',
      status: 'completed',
      credited_to_income: false,
      created_at: past.toISOString(),
    },
  ];
}
