import {
  CURRENCY_CONFIG,
  EXPENSE_CATEGORIES,
  type AIInsightItem,
  type AIInsightsPayload,
  type CategoryBudget,
  type CurrencyCode,
  type ExpenseCategory,
  type SavingsGoal,
  type Transaction,
  type UserProfile,
} from './types';

export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'INR',
  compact = false
): string {
  const cfg = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.INR;
  const safeVal = Number.isFinite(amount) ? amount : 0;
  const isNeg = safeVal < 0;
  const abs = Math.abs(safeVal);

  if (compact && abs >= 100000) {
    const formatted =
      currency === 'INR'
        ? `${(abs / 100000).toFixed(1)}L`
        : `${(abs / 1000).toFixed(1)}k`;
    return `${isNeg ? '-' : ''}${cfg.symbol}${formatted}`;
  }

  const formatted = new Intl.NumberFormat(cfg.locale, {
    maximumFractionDigits: abs % 1 === 0 ? 0 : 2,
    minimumFractionDigits: 0,
  }).format(abs);

  return `${isNeg ? '-' : ''}${cfg.symbol}${formatted}`;
}

export function getCategoryMeta(category: string) {
  return (
    EXPENSE_CATEGORIES.find((c) => c.name === category) ||
    EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1]
  );
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getMonthKey(year: number, monthIndex0: number): string {
  return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}`;
}

export function filterTransactionsByMonth(
  transactions: Transaction[],
  year: number,
  monthIndex0: number
): Transaction[] {
  const prefix = getMonthKey(year, monthIndex0);
  return transactions.filter((t) => t.transaction_date.startsWith(prefix));
}

export interface MonthlyDashboardSummary {
  totalIncome: number;
  recordedIncome: number;
  extraIncome: number;
  pocketMoneySource: 'setting' | 'combined' | 'recorded';
  totalExpenses: number;
  remainingBalance: number;
  monthlySavings: number;
  savingsRate: number;
  budgetLimit: number;
  budgetUtilizationPct: number;
  remainingAllowance: number;
  prevMonthExpenses: number;
  expenseChangePct: number | null;
  categoryTotals: Array<{
    category: ExpenseCategory;
    shortName: string;
    amount: number;
    sharePct: number;
    color: string;
    count: number;
  }>;
  dailySeries: Array<{
    date: string;
    label: string;
    expense: number;
    cumulative: number;
  }>;
}

export function computeMonthlySummary(
  transactions: Transaction[],
  profile: UserProfile,
  referenceDate: Date = new Date()
): MonthlyDashboardSummary {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();

  const currentMonthTx = filterTransactionsByMonth(transactions, year, month);
  const prevDate = new Date(year, month - 1, 1);
  const prevMonthTx = filterTransactionsByMonth(
    transactions,
    prevDate.getFullYear(),
    prevDate.getMonth()
  );

  const expenses = currentMonthTx.filter((t) => t.type === 'expense');
  const incomes = currentMonthTx.filter((t) => t.type === 'income');

  const now = new Date();
  const isCurrentMonth =
    year === now.getFullYear() && month === now.getMonth();

  const recordedIncome = incomes.reduce((sum, t) => sum + t.amount, 0);
  const extraIncome = incomes
    .filter((t) => t.category !== 'Monthly Pocket Money')
    .reduce((sum, t) => sum + t.amount, 0);
  const defaultPocketMoney = profile.monthly_income || 0;

  let totalIncome: number;
  let pocketMoneySource: MonthlyDashboardSummary['pocketMoneySource'];
  if (isCurrentMonth && defaultPocketMoney > 0) {
    totalIncome = defaultPocketMoney + extraIncome;
    pocketMoneySource = extraIncome > 0 ? 'combined' : 'setting';
  } else if (recordedIncome > 0) {
    totalIncome = recordedIncome;
    pocketMoneySource = 'recorded';
  } else {
    totalIncome = defaultPocketMoney;
    pocketMoneySource = 'setting';
  }

  const totalExpenses = expenses.reduce((sum, t) => sum + t.amount, 0);
  const remainingBalance = totalIncome - totalExpenses;
  const monthlySavings = Math.max(0, totalIncome - totalExpenses);
  const savingsRate =
    totalIncome > 0 ? Math.round((monthlySavings / totalIncome) * 100) : 0;

  const budgetLimit = profile.monthly_budget || 0;
  const budgetUtilizationPct =
    budgetLimit > 0 ? Math.round((totalExpenses / budgetLimit) * 1000) / 10 : 0;
  const remainingAllowance = budgetLimit - totalExpenses;

  const prevMonthExpenses = prevMonthTx
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const expenseChangePct =
    prevMonthExpenses > 0
      ? Math.round(
          ((totalExpenses - prevMonthExpenses) / prevMonthExpenses) * 100
        )
      : null;

  const catMap = new Map<ExpenseCategory, { amount: number; count: number }>();
  for (const exp of expenses) {
    const key = exp.category as ExpenseCategory;
    const prev = catMap.get(key) || { amount: 0, count: 0 };
    catMap.set(key, { amount: prev.amount + exp.amount, count: prev.count + 1 });
  }

  const categoryTotals = EXPENSE_CATEGORIES.map((meta) => {
    const entry = catMap.get(meta.name) || { amount: 0, count: 0 };
    return {
      category: meta.name,
      shortName: meta.shortName,
      amount: entry.amount,
      sharePct:
        totalExpenses > 0
          ? Math.round((entry.amount / totalExpenses) * 1000) / 10
          : 0,
      color: meta.color,
      count: entry.count,
    };
  })
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const maxDay = isCurrentMonth
    ? Math.min(daysInMonth, now.getDate())
    : daysInMonth;

  const dailyMap = new Map<string, number>();
  for (const exp of expenses) {
    dailyMap.set(
      exp.transaction_date,
      (dailyMap.get(exp.transaction_date) || 0) + exp.amount
    );
  }

  let running = 0;
  const dailySeries: MonthlyDashboardSummary['dailySeries'] = [];
  for (let day = 1; day <= maxDay; day++) {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const amt = dailyMap.get(iso) || 0;
    running += amt;
    dailySeries.push({
      date: iso,
      label: `${day} ${referenceDate.toLocaleString('en-US', { month: 'short' })}`,
      expense: amt,
      cumulative: running,
    });
  }

  return {
    totalIncome,
    recordedIncome,
    extraIncome,
    pocketMoneySource,
    totalExpenses,
    remainingBalance,
    monthlySavings,
    savingsRate,
    budgetLimit,
    budgetUtilizationPct,
    remainingAllowance,
    prevMonthExpenses,
    expenseChangePct,
    categoryTotals,
    dailySeries,
  };
}

export interface WeeklyReportSummary {
  totalSpent: number;
  avgDailySpending: number;
  mostExpensiveDay: { label: string; date: string; amount: number } | null;
  mostFrequentCategory: { category: string; count: number; amount: number } | null;
  dailyBreakdown: Array<{
    date: string;
    dayLabel: string;
    amount: number;
    count: number;
  }>;
  transactionCount: number;
}

export function computeWeeklyReport(
  transactions: Transaction[],
  referenceDate: Date = new Date()
): WeeklyReportSummary {
  const days: Array<{ date: string; dayLabel: string; amount: number; count: number }> = [];
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    days.push({
      date: toISODate(d),
      dayLabel: d.toLocaleDateString('en-US', { weekday: 'short' }),
      amount: 0,
      count: 0,
    });
  }

  const dateSet = new Set(days.map((d) => d.date));
  const weekExpenses = transactions.filter(
    (t) => t.type === 'expense' && dateSet.has(t.transaction_date)
  );

  const catCounts = new Map<string, { count: number; amount: number }>();

  for (const exp of weekExpenses) {
    const slot = days.find((d) => d.date === exp.transaction_date);
    if (slot) {
      slot.amount += exp.amount;
      slot.count += 1;
    }
    const cur = catCounts.get(exp.category) || { count: 0, amount: 0 };
    catCounts.set(exp.category, {
      count: cur.count + 1,
      amount: cur.amount + exp.amount,
    });
  }

  const totalSpent = weekExpenses.reduce((s, t) => s + t.amount, 0);
  const avgDailySpending = Math.round(totalSpent / 7);

  let mostExpensiveDay: WeeklyReportSummary['mostExpensiveDay'] = null;
  for (const d of days) {
    if (d.amount > 0 && (!mostExpensiveDay || d.amount > mostExpensiveDay.amount)) {
      mostExpensiveDay = { label: d.dayLabel, date: d.date, amount: d.amount };
    }
  }

  let mostFrequentCategory: WeeklyReportSummary['mostFrequentCategory'] = null;
  for (const [category, stats] of catCounts.entries()) {
    if (
      !mostFrequentCategory ||
      stats.count > mostFrequentCategory.count ||
      (stats.count === mostFrequentCategory.count &&
        stats.amount > mostFrequentCategory.amount)
    ) {
      mostFrequentCategory = { category, ...stats };
    }
  }

  return {
    totalSpent,
    avgDailySpending,
    mostExpensiveDay,
    mostFrequentCategory,
    dailyBreakdown: days,
    transactionCount: weekExpenses.length,
  };
}

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  expenses: number;
  income: number;
  savings: number;
}

export function computeMultiMonthTrends(
  transactions: Transaction[],
  profile: UserProfile,
  monthsBack = 6,
  referenceDate: Date = new Date()
): MonthlyTrendPoint[] {
  const result: MonthlyTrendPoint[] = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - i, 1);
    const key = getMonthKey(d.getFullYear(), d.getMonth());
    const monthTx = filterTransactionsByMonth(transactions, d.getFullYear(), d.getMonth());
    const expenses = monthTx
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const monthIncomes = monthTx.filter((t) => t.type === 'income');
    const recordedInc = monthIncomes.reduce((s, t) => s + t.amount, 0);
    const extraInc = monthIncomes
      .filter((t) => t.category !== 'Monthly Pocket Money')
      .reduce((s, t) => s + t.amount, 0);
    const defaultPocketMoney = profile.monthly_income || 0;
    const income =
      i === 0 && defaultPocketMoney > 0
        ? defaultPocketMoney + extraInc
        : recordedInc > 0
          ? recordedInc
          : i === 0 || expenses > 0
            ? defaultPocketMoney
            : 0;
    result.push({
      monthKey: key,
      label: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
      expenses,
      income,
      savings: Math.max(0, income - expenses),
    });
  }
  return result;
}

export interface ExpensePrediction {
  hasEnoughData: boolean;
  reason?: string;
  currentMonthSpend: number;
  daysElapsed: number;
  daysInMonth: number;
  daysRemaining: number;
  avgDailySpend: number;
  predictedMonthEndSpend: number;
  expectedRemainingBudget: number;
  confidence: 'Low' | 'Moderate' | 'High';
  projectedOverspend: boolean;
  weekdayAvg: number;
  weekendAvg: number;
}

export function computeExpensePrediction(
  transactions: Transaction[],
  profile: UserProfile,
  referenceDate: Date = new Date()
): ExpensePrediction {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysElapsed = Math.max(1, referenceDate.getDate());
  const daysRemaining = Math.max(0, daysInMonth - daysElapsed);

  const monthExpenses = filterTransactionsByMonth(transactions, year, month).filter(
    (t) => t.type === 'expense'
  );
  const currentMonthSpend = monthExpenses.reduce((s, t) => s + t.amount, 0);

  const distinctDays = new Set(monthExpenses.map((t) => t.transaction_date)).size;

  if (monthExpenses.length < 3 || distinctDays < 2) {
    return {
      hasEnoughData: false,
      reason:
        'Record at least 3 expenses across 2 or more days this month so PocketPilot can calculate an accurate month-end spending projection.',
      currentMonthSpend,
      daysElapsed,
      daysInMonth,
      daysRemaining,
      avgDailySpend: Math.round(currentMonthSpend / daysElapsed),
      predictedMonthEndSpend: currentMonthSpend,
      expectedRemainingBudget: (profile.monthly_budget || 0) - currentMonthSpend,
      confidence: 'Low',
      projectedOverspend: false,
      weekdayAvg: 0,
      weekendAvg: 0,
    };
  }

  let weekdayTotal = 0;
  let weekendTotal = 0;
  let elapsedWeekdays = 0;
  let elapsedWeekends = 0;

  for (let d = 1; d <= daysElapsed; d++) {
    const dow = new Date(year, month, d).getDay();
    if (dow === 0 || dow === 6) elapsedWeekends++;
    else elapsedWeekdays++;
  }

  for (const exp of monthExpenses) {
    const dow = parseLocalDate(exp.transaction_date).getDay();
    if (dow === 0 || dow === 6) weekendTotal += exp.amount;
    else weekdayTotal += exp.amount;
  }

  const avgDailySpend = currentMonthSpend / daysElapsed;
  const weekdayAvg =
    elapsedWeekdays > 0 ? weekdayTotal / elapsedWeekdays : avgDailySpend;
  const weekendAvg =
    elapsedWeekends > 0 ? weekendTotal / elapsedWeekends : avgDailySpend;

  let remainingWeekdays = 0;
  let remainingWeekends = 0;
  for (let d = daysElapsed + 1; d <= daysInMonth; d++) {
    const dow = new Date(year, month, d).getDay();
    if (dow === 0 || dow === 6) remainingWeekends++;
    else remainingWeekdays++;
  }

  // Blend linear pace (60%) and day-type weighted pace (40%) for stability
  const linearProjected = currentMonthSpend + avgDailySpend * daysRemaining;
  const weightedProjected =
    currentMonthSpend +
    weekdayAvg * remainingWeekdays +
    weekendAvg * remainingWeekends;

  const predictedMonthEndSpend = Math.round(
    linearProjected * 0.6 + weightedProjected * 0.4
  );

  const budget = profile.monthly_budget || 0;
  const expectedRemainingBudget = budget - predictedMonthEndSpend;

  let confidence: ExpensePrediction['confidence'] = 'Low';
  if (daysElapsed >= 10 && distinctDays >= 6 && monthExpenses.length >= 10) {
    confidence = 'High';
  } else if (daysElapsed >= 5 && distinctDays >= 3) {
    confidence = 'Moderate';
  }

  return {
    hasEnoughData: true,
    currentMonthSpend,
    daysElapsed,
    daysInMonth,
    daysRemaining,
    avgDailySpend: Math.round(avgDailySpend),
    predictedMonthEndSpend,
    expectedRemainingBudget,
    confidence,
    projectedOverspend: budget > 0 && predictedMonthEndSpend > budget,
    weekdayAvg: Math.round(weekdayAvg),
    weekendAvg: Math.round(weekendAvg),
  };
}

export interface HealthScoreFactor {
  label: string;
  score: number;
  maxScore: number;
  detail: string;
}

export interface FinancialHealthReport {
  score: number;
  category: 'Excellent' | 'Strong' | 'Steady' | 'Needs Attention' | 'At Risk';
  factors: HealthScoreFactor[];
  tips: string[];
}

export function computeFinancialHealthScore(
  transactions: Transaction[],
  budgets: CategoryBudget[],
  goals: SavingsGoal[],
  profile: UserProfile,
  referenceDate: Date = new Date()
): FinancialHealthReport {
  const summary = computeMonthlySummary(transactions, profile, referenceDate);
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const monthExpenses = filterTransactionsByMonth(transactions, year, month).filter(
    (t) => t.type === 'expense'
  );

  // 1. Budget Adherence (30 pts)
  let budgetScore = 22;
  let budgetDetail = 'Set a monthly budget to measure adherence.';
  if (summary.budgetLimit > 0) {
    const pct = summary.budgetUtilizationPct;
    if (pct <= 70) {
      budgetScore = 30;
      budgetDetail = `Using ${pct}% of monthly limit — comfortably on track.`;
    } else if (pct <= 85) {
      budgetScore = 25;
      budgetDetail = `Using ${pct}% of monthly limit — healthy pacing.`;
    } else if (pct <= 100) {
      budgetScore = 17;
      budgetDetail = `Using ${pct}% of monthly limit — approaching cap.`;
    } else {
      const over = Math.min(100, pct - 100);
      budgetScore = Math.max(4, Math.round(14 - over * 0.25));
      budgetDetail = `Exceeded monthly limit (${pct}% used).`;
    }
  }

  // 2. Savings Progress (25 pts)
  let savingsScore = 12;
  let savingsDetail = 'Add income or savings goals to track savings rate.';
  if (summary.totalIncome > 0) {
    const targetPct =
      profile.savings_target > 0
        ? Math.min(50, (profile.savings_target / summary.totalIncome) * 100)
        : 20;
    const ratio = summary.savingsRate / Math.max(10, targetPct);
    savingsScore = Math.min(25, Math.max(2, Math.round(ratio * 22)));
    if (goals.length > 0) {
      const totalSaved = goals.reduce((s, g) => s + g.current_amount, 0);
      if (totalSaved > 0) savingsScore = Math.min(25, savingsScore + 3);
    }
    savingsDetail = `Currently retaining ${summary.savingsRate}% of monthly funds.`;
  }

  // 3. Overspending Frequency across Category Budgets (20 pts)
  let overspendScore = 18;
  let exceededCount = 0;
  const activeBudgets = budgets.filter(
    (b) => b.month === month + 1 && b.year === year && b.budget_amount > 0
  );
  if (activeBudgets.length > 0) {
    for (const b of activeBudgets) {
      const spent =
        summary.categoryTotals.find((c) => c.category === b.category)?.amount || 0;
      if (spent > b.budget_amount) exceededCount++;
    }
    overspendScore = Math.max(4, 20 - exceededCount * 6);
  }
  const overspendDetail =
    activeBudgets.length === 0
      ? 'No category caps configured yet.'
      : exceededCount === 0
        ? `All ${activeBudgets.length} category budgets within limits.`
        : `${exceededCount} of ${activeBudgets.length} category budgets exceeded.`;

  // 4. Spending Consistency (15 pts)
  let consistencyScore = 10;
  let consistencyDetail = 'Log more days to evaluate daily spending volatility.';
  const dailyTotals = summary.dailySeries
    .map((d) => d.expense)
    .filter((v) => v > 0);
  if (dailyTotals.length >= 3) {
    const mean =
      dailyTotals.reduce((a, b) => a + b, 0) / dailyTotals.length;
    const variance =
      dailyTotals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) /
      dailyTotals.length;
    const cv = mean > 0 ? Math.sqrt(variance) / mean : 0;
    if (cv < 0.65) {
      consistencyScore = 15;
      consistencyDetail = 'Steady, predictable daily spending pattern.';
    } else if (cv < 1.1) {
      consistencyScore = 11;
      consistencyDetail = 'Moderate day-to-day spending fluctuations.';
    } else {
      consistencyScore = 6;
      consistencyDetail = 'High single-day spikes detected in spending.';
    }
  }

  // 5. Tracking Consistency (10 pts)
  const trackedDays = new Set(monthExpenses.map((e) => e.transaction_date)).size;
  const daysElapsed = Math.max(1, referenceDate.getDate());
  const trackingRatio = Math.min(1, trackedDays / Math.min(daysElapsed, 12));
  const trackingScore =
    monthExpenses.length === 0 ? 2 : Math.max(4, Math.round(trackingRatio * 10));
  const trackingDetail = `Logged expenses on ${trackedDays} distinct day${trackedDays === 1 ? '' : 's'} this month.`;

  const score = Math.min(
    100,
    Math.max(
      0,
      budgetScore + savingsScore + overspendScore + consistencyScore + trackingScore
    )
  );

  let category: FinancialHealthReport['category'] = 'Steady';
  if (score >= 85) category = 'Excellent';
  else if (score >= 70) category = 'Strong';
  else if (score >= 55) category = 'Steady';
  else if (score >= 40) category = 'Needs Attention';
  else category = 'At Risk';

  const tips: string[] = [];
  if (summary.budgetLimit > 0 && summary.budgetUtilizationPct > 80) {
    tips.push(
      `Trim discretionary spends this week to stay under your ${formatCurrency(summary.budgetLimit, profile.currency)} monthly limit.`
    );
  }
  if (exceededCount > 0) {
    tips.push(
      `Review the ${exceededCount} category budget${exceededCount > 1 ? 's' : ''} you exceeded and reallocate funds from lower-spend categories.`
    );
  }
  if (summary.savingsRate < 20) {
    tips.push(
      'Try automating a small transfer into a savings goal as soon as you receive your pocket money.'
    );
  }
  if (consistencyScore < 10) {
    tips.push(
      'Set a daily spending cap in Settings to catch large impulse purchases before they disrupt your month.'
    );
  }
  if (tips.length === 0) {
    tips.push(
      'Great discipline so far — consider raising your monthly savings target or contributing extra balance toward a long-term goal.'
    );
  }

  return {
    score,
    category,
    factors: [
      { label: 'Budget Adherence', score: budgetScore, maxScore: 30, detail: budgetDetail },
      { label: 'Savings Progress', score: savingsScore, maxScore: 25, detail: savingsDetail },
      { label: 'Overspending Control', score: overspendScore, maxScore: 20, detail: overspendDetail },
      { label: 'Spending Consistency', score: consistencyScore, maxScore: 15, detail: consistencyDetail },
      { label: 'Tracking Habit', score: trackingScore, maxScore: 10, detail: trackingDetail },
    ],
    tips,
  };
}

export function generateRuleBasedInsights(
  transactions: Transaction[],
  budgets: CategoryBudget[],
  profile: UserProfile,
  referenceDate: Date = new Date()
): AIInsightsPayload {
  const summary = computeMonthlySummary(transactions, profile, referenceDate);
  const prediction = computeExpensePrediction(transactions, profile, referenceDate);
  const cur = profile.currency;
  const insights: AIInsightItem[] = [];
  let savingsOpportunityAmount = 0;

  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const prevDate = new Date(year, month - 1, 1);
  const prevMonthExpenses = filterTransactionsByMonth(
    transactions,
    prevDate.getFullYear(),
    prevDate.getMonth()
  ).filter((t) => t.type === 'expense');

  // 1. Month-over-month category spike check
  for (const cat of summary.categoryTotals.slice(0, 3)) {
    const prevCatTotal = prevMonthExpenses
      .filter((t) => t.category === cat.category)
      .reduce((s, t) => s + t.amount, 0);
    if (prevCatTotal > 0 && cat.amount > prevCatTotal * 1.15) {
      const incPct = Math.round(((cat.amount - prevCatTotal) / prevCatTotal) * 100);
      const potentialSave = Math.round((cat.amount - prevCatTotal) * 0.6);
      savingsOpportunityAmount += potentialSave;
      insights.push({
        title: `${cat.shortName} spending climbed ${incPct}% vs last month`,
        observation: `You spent ${formatCurrency(cat.amount, cur)} on ${cat.category} this month compared to ${formatCurrency(prevCatTotal, cur)} last month.`,
        action: `Capping ${cat.shortName.toLowerCase()} outings for the rest of the month could save around ${formatCurrency(potentialSave, cur)}.`,
        impact: incPct >= 25 ? 'high' : 'medium',
        category: cat.category,
      });
    }
  }

  // 2. Weekend vs Weekday behavior
  if (prediction.hasEnoughData && prediction.weekendAvg > prediction.weekdayAvg * 1.25 && prediction.weekendAvg > 0) {
    const ratioPct = Math.round(
      ((prediction.weekendAvg - prediction.weekdayAvg) / Math.max(1, prediction.weekdayAvg)) * 100
    );
    const saveEst = Math.round((prediction.weekendAvg - prediction.weekdayAvg) * 3);
    savingsOpportunityAmount += saveEst;
    insights.push({
      title: `Weekend spending runs ${ratioPct}% higher than weekdays`,
      observation: `Your average weekend spend is ${formatCurrency(prediction.weekendAvg, cur)}/day versus ${formatCurrency(prediction.weekdayAvg, cur)}/day on weekdays.`,
      action: `Set a dedicated weekend cash/UPI allowance to keep Saturday and Sunday plans predictable.`,
      impact: 'medium',
    });
  }

  // 3. Approaching or exceeded category budgets
  const activeBudgets = budgets.filter(
    (b) => b.month === month + 1 && b.year === year && b.budget_amount > 0
  );
  for (const b of activeBudgets) {
    const spent =
      summary.categoryTotals.find((c) => c.category === b.category)?.amount || 0;
    const pct = Math.round((spent / b.budget_amount) * 100);
    if (pct >= profile.alert_thresholds.warning) {
      insights.push({
        title: `${b.category} is at ${pct}% of its monthly cap`,
        observation: `You have spent ${formatCurrency(spent, cur)} out of your ${formatCurrency(b.budget_amount, cur)} ${b.category} budget.`,
        action:
          pct >= 100
            ? `Pause non-essential ${b.category.toLowerCase()} expenses until next month or trim another category to balance out.`
            : `Only ${formatCurrency(b.budget_amount - spent, cur)} remains — space out purchases over the remaining ${prediction.daysRemaining} days.`,
        impact: pct >= 90 ? 'high' : 'medium',
        category: b.category,
      });
    }
  }

  // 4. Top discretionary category optimization
  const discretionary = summary.categoryTotals.find((c) =>
    ['Food and Drinks', 'Shopping', 'Entertainment'].includes(c.category)
  );
  if (discretionary && discretionary.sharePct >= 28) {
    const trim = Math.round(discretionary.amount * 0.15);
    savingsOpportunityAmount += trim;
    insights.push({
      title: `${discretionary.shortName} represents ${discretionary.sharePct}% of total expenses`,
      observation: `${discretionary.category} is your largest flexible category at ${formatCurrency(discretionary.amount, cur)} across ${discretionary.count} transactions.`,
      action: `Reducing ${discretionary.shortName.toLowerCase()} spend by just 15% frees up ${formatCurrency(trim, cur)} toward your savings goals.`,
      impact: 'medium',
      category: discretionary.category,
    });
  }

  // 5. Empty or healthy fallback
  if (insights.length === 0) {
    if (summary.totalExpenses === 0) {
      insights.push({
        title: 'Start logging daily expenses for personalized tips',
        observation: 'No expenses have been logged for the current month yet.',
        action: 'Record your canteen meals, metro/auto fares, and subscriptions for 3–5 days to unlock pattern analysis.',
        impact: 'low',
      });
    } else {
      insights.push({
        title: 'Your spending pace is well controlled this month',
        observation: `You have used ${summary.budgetUtilizationPct}% of your monthly budget with ${formatCurrency(Math.max(0, summary.remainingBalance), cur)} remaining.`,
        action: `Consider transferring 10% of your remaining balance (${formatCurrency(Math.round(Math.max(0, summary.remainingBalance) * 0.1), cur)}) into an active savings goal.`,
        impact: 'low',
      });
    }
  }

  const summaryText =
    summary.totalExpenses === 0
      ? 'Add a few transactions this month to unlock rule-based spending comparisons and category forecasts.'
      : `Based on ${summary.categoryTotals.reduce((s, c) => s + c.count, 0)} transactions this month totaling ${formatCurrency(summary.totalExpenses, cur)}, PocketPilot's deterministic analyzer identified ${insights.length} actionable area${insights.length === 1 ? '' : 's'} to optimize your budget.`;

  return {
    source: 'rule-based',
    generatedAt: new Date().toISOString(),
    summary: summaryText,
    insights: insights.slice(0, 5),
    savingsOpportunityAmount: Math.round(savingsOpportunityAmount),
  };
}
