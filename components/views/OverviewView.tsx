'use client';

import React, { useMemo, useState } from 'react';
import {
  Wallet,
  TrendingDown,
  Scale,
  PiggyBank,
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  ScanLine,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { usePocketPilot } from '../PocketPilotProvider';
import { CategoryIcon } from '../CategoryIcon';
import {
  computeExpensePrediction,
  computeFinancialHealthScore,
  computeMonthlySummary,
  formatCurrency,
} from '@/lib/finance-engine';
import type { Transaction } from '@/lib/types';

interface OverviewViewProps {
  onAddExpense: (withScanner?: boolean) => void;
  onEditTransaction: (tx: Transaction) => void;
}

export function OverviewView({
  onAddExpense,
  onEditTransaction,
}: OverviewViewProps) {
  const {
    profile,
    transactions,
    budgets,
    goals,
    dataLoading,
    setActiveTab,
  } = usePocketPilot();

  const [monthOffset, setMonthOffset] = useState(0);

  const referenceDate = useMemo(() => {
    const now = new Date();
    if (monthOffset === 0) return now;
    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 15);
  }, [monthOffset]);

  const monthLabel = referenceDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const cur = profile?.currency || 'INR';

  const summary = useMemo(() => {
    if (!profile) return null;
    return computeMonthlySummary(transactions, profile, referenceDate);
  }, [transactions, profile, referenceDate]);

  const prediction = useMemo(() => {
    if (!profile) return null;
    return computeExpensePrediction(transactions, profile, new Date());
  }, [transactions, profile]);

  const health = useMemo(() => {
    if (!profile) return null;
    return computeFinancialHealthScore(
      transactions,
      budgets,
      goals,
      profile,
      new Date()
    );
  }, [transactions, budgets, goals, profile]);

  if (dataLoading || !profile || !summary) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-32 rounded-2xl bg-slate-200 dark:bg-slate-800/60"
            />
          ))}
        </div>
        <div className="h-36 rounded-2xl bg-slate-200 dark:bg-slate-800/60" />
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-80 rounded-2xl bg-slate-200 dark:bg-slate-800/60" />
          <div className="lg:col-span-5 h-80 rounded-2xl bg-slate-200 dark:bg-slate-800/60" />
        </div>
      </div>
    );
  }

  const thresholds = profile.alert_thresholds;
  const budgetPctClamped = Math.min(100, Math.max(0, summary.budgetUtilizationPct));
  const budgetState =
    summary.budgetLimit <= 0
      ? 'unset'
      : summary.budgetUtilizationPct >= thresholds.exceeded
        ? 'exceeded'
        : summary.budgetUtilizationPct >= thresholds.critical
          ? 'critical'
          : summary.budgetUtilizationPct >= thresholds.warning
            ? 'warning'
            : 'healthy';

  const recentTx = transactions.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Period Selector Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMonthOffset((o) => o - 1)}
            className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-sm font-semibold text-slate-900 dark:text-white min-w-[160px] text-center">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={() => setMonthOffset((o) => Math.min(0, o + 1))}
            disabled={monthOffset === 0}
            className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Financial Health:{' '}
            <button
              type="button"
              onClick={() => setActiveTab('insights')}
              className="font-mono tabular-nums font-semibold text-teal-600 dark:text-teal-400 hover:underline"
            >
              {health?.score}/100 ({health?.category})
            </button>
          </span>
        </div>
      </div>

      {/* 4 Financial Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Pocket Money
            </span>
            <Wallet className="h-4 w-4 text-teal-500" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-3">
            {formatCurrency(summary.totalIncome, cur)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {summary.pocketMoneySource === 'combined'
              ? `Default allowance + ${formatCurrency(summary.extraIncome, cur)} extra income`
              : summary.pocketMoneySource === 'recorded'
                ? 'From recorded monthly income'
                : 'Based on monthly pocket money setting'}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Expenses
            </span>
            <TrendingDown className="h-4 w-4 text-cyan-500" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-3">
            {formatCurrency(summary.totalExpenses, cur)}
          </p>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs">
            {summary.expenseChangePct !== null ? (
              <span
                className={`inline-flex items-center gap-0.5 font-mono tabular-nums font-medium ${
                  summary.expenseChangePct > 0
                    ? 'text-orange-600 dark:text-orange-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {summary.expenseChangePct > 0 ? (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDownRight className="h-3.5 w-3.5" />
                )}
                {Math.abs(summary.expenseChangePct)}% vs last month
              </span>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">
                No prior month spend to compare
              </span>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Remaining Balance
            </span>
            <Scale className="h-4 w-4 text-emerald-500" />
          </div>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-3 ${
              summary.remainingBalance < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatCurrency(summary.remainingBalance, cur)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Available pocket money after expenses
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Monthly Savings
            </span>
            <PiggyBank className="h-4 w-4 text-teal-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-3">
            {formatCurrency(summary.monthlySavings, cur)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-mono tabular-nums">
            {summary.savingsRate}% saved · Target{' '}
            {formatCurrency(profile.savings_target || 0, cur)}
          </p>
        </div>
      </div>

      {/* Budget Utilization Card */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Monthly Budget Utilization
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {summary.budgetLimit > 0 ? (
                <>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-200">
                    {formatCurrency(summary.totalExpenses, cur)}
                  </span>{' '}
                  spent out of{' '}
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-200">
                    {formatCurrency(summary.budgetLimit, cur)}
                  </span>{' '}
                  monthly budget
                </>
              ) : (
                'Set a monthly spending limit in Budgets to track utilization.'
              )}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {budgetState === 'exceeded' && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                <AlertOctagon className="h-4 w-4" />
                Overspent ({summary.budgetUtilizationPct}%)
              </span>
            )}
            {budgetState === 'critical' && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 dark:text-orange-400">
                <AlertTriangle className="h-4 w-4" />
                High Usage ({summary.budgetUtilizationPct}%)
              </span>
            )}
            {budgetState === 'warning' && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4" />
                Approaching Limit ({summary.budgetUtilizationPct}%)
              </span>
            )}
            {budgetState === 'healthy' && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                On Track ({summary.budgetUtilizationPct}%)
              </span>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('budgets')}
              className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline whitespace-nowrap"
            >
              Adjust Budget
            </button>
          </div>
        </div>

        <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              budgetState === 'exceeded'
                ? 'bg-rose-500'
                : budgetState === 'critical'
                  ? 'bg-orange-500'
                  : budgetState === 'warning'
                    ? 'bg-amber-400'
                    : 'bg-gradient-to-r from-teal-500 to-emerald-400'
            }`}
            style={{ width: `${budgetPctClamped}%` }}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            {summary.remainingAllowance >= 0
              ? `Remaining allowance: ${formatCurrency(summary.remainingAllowance, cur)}`
              : `Over budget by: ${formatCurrency(Math.abs(summary.remainingAllowance), cur)}`}
          </span>
          {prediction?.hasEnoughData && monthOffset === 0 && (
            <span className="font-mono tabular-nums">
              Projected month-end:{' '}
              <strong
                className={
                  prediction.projectedOverspend
                    ? 'text-orange-500'
                    : 'text-slate-900 dark:text-slate-200'
                }
              >
                {formatCurrency(prediction.predictedMonthEndSpend, cur)}
              </strong>{' '}
              (Estimate · {prediction.confidence} confidence)
            </span>
          )}
        </div>
      </div>

      {/* Charts Row: Daily Spending Trend + Category Breakdown Donut */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Monthly Spending Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily expenses recorded during {monthLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
            >
              Full Reports
            </button>
          </div>

          {summary.totalExpenses === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No expenses recorded for {monthLabel}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                Log your first daily expense or scan a receipt to see your spending curve appear here.
              </p>
              <button
                type="button"
                onClick={() => onAddExpense(false)}
                className="mt-4 px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                Log First Expense
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={summary.dailySeries}
                  margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="ppSpendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148,163,184,0.16)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#94A3B8' }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#94A3B8' }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => formatCurrency(Number(v), cur, true)}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: '1px solid #1E293B',
                      borderRadius: '12px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown) => [
                      formatCurrency(Number(val) || 0, cur),
                      'Daily Spend',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="expense"
                    stroke="#14B8A6"
                    strokeWidth={2.2}
                    fill="url(#ppSpendGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Spending by Category
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real share of {monthLabel} expenses
              </p>
            </div>
          </div>

          {summary.categoryTotals.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
              Add expenses to see your category breakdown.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4 items-center">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={summary.categoryTotals}
                      dataKey="amount"
                      nameKey="shortName"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {summary.categoryTotals.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: '1px solid #1E293B',
                        borderRadius: '10px',
                        color: '#F8FAFC',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown) =>
                        formatCurrency(Number(val) || 0, cur)
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {summary.categoryTotals.slice(0, 6).map((cat) => (
                  <div
                    key={cat.category}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="text-slate-700 dark:text-slate-300 truncate">
                        {cat.shortName}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white shrink-0">
                      {formatCurrency(cat.amount, cur)}{' '}
                      <span className="text-slate-400 font-normal">
                        ({cat.sharePct}%)
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Recent Transactions + Active Savings Goals */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Recent Transactions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any entry to view or edit details
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('expenses')}
              className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
            >
              View All
            </button>
          </div>

          {recentTx.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No transactions yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Start by recording a daily expense or scanning a receipt.
              </p>
              <div className="mt-4 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onAddExpense(false)}
                  className="px-4 py-2 rounded-xl bg-teal-500 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Expense
                </button>
                <button
                  type="button"
                  onClick={() => onAddExpense(true)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5"
                >
                  <ScanLine className="h-3.5 w-3.5" /> Scan Receipt
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {recentTx.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => onEditTransaction(tx)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 -mx-2 rounded-xl transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIcon
                      category={tx.category}
                      type={tx.type}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {tx.title}
                        </p>
                        {(tx.quantity ?? 1) > 1 && (
                          <span className="text-[11px] font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-300 bg-teal-500/12 px-1.5 py-0.5 rounded-md shrink-0">
                            ×{tx.quantity}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {tx.category} · {tx.transaction_date} · {tx.payment_method}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-sm font-mono tabular-nums font-semibold shrink-0 ${
                      tx.type === 'income'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'}
                    {formatCurrency(tx.amount, cur)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Savings Goals Progress
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Track your upcoming student milestones
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('goals')}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
              >
                Manage Goals
              </button>
            </div>

            {goals.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No savings goals yet. Set a goal for a laptop, headphones, or emergency fund.
              </div>
            ) : (
              <div className="space-y-4">
                {goals.slice(0, 3).map((goal) => {
                  const pct =
                    goal.target_amount > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (goal.current_amount / goal.target_amount) * 100
                          )
                        )
                      : 0;
                  return (
                    <div key={goal.id}>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-slate-900 dark:text-white truncate pr-2">
                          {goal.title}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                          {pct}% · {formatCurrency(goal.current_amount, cur)} /{' '}
                          {formatCurrency(goal.target_amount, cur)}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Want personalized tips to save faster?
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('insights')}
              className="font-semibold text-teal-600 dark:text-teal-400 hover:underline"
            >
              Open AI Coach →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
