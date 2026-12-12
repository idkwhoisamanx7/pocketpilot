'use client';

import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { usePocketPilot } from '../PocketPilotProvider';
import {
  computeMonthlySummary,
  computeMultiMonthTrends,
  computeWeeklyReport,
  formatCurrency,
} from '@/lib/finance-engine';

export function ReportsView() {
  const { profile, transactions } = usePocketPilot();
  const [viewMode, setViewMode] = useState<'weekly' | 'monthly'>('weekly');

  const cur = profile?.currency || 'INR';

  const weekly = useMemo(
    () => computeWeeklyReport(transactions, new Date()),
    [transactions]
  );

  const monthly = useMemo(
    () => (profile ? computeMonthlySummary(transactions, profile, new Date()) : null),
    [transactions, profile]
  );

  const multiMonth = useMemo(
    () => (profile ? computeMultiMonthTrends(transactions, profile, 6) : []),
    [transactions, profile]
  );

  if (!profile || !monthly) return null;

  return (
    <div className="space-y-6">
      {/* Segmented Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setViewMode('weekly')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              viewMode === 'weekly'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Weekly Report (7 Days)
          </button>
          <button
            type="button"
            onClick={() => setViewMode('monthly')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              viewMode === 'monthly'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Monthly Report &amp; Trends
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          All figures computed live from {transactions.length} recorded transaction
          {transactions.length === 1 ? '' : 's'}
        </p>
      </div>

      {viewMode === 'weekly' ? (
        <div className="space-y-6">
          {/* Weekly KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total Spent This Week
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-2">
                {formatCurrency(weekly.totalSpent, cur)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Across {weekly.transactionCount} expense
                {weekly.transactionCount === 1 ? '' : 's'}
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Average Daily Spending
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-cyan-600 dark:text-cyan-400 mt-2">
                {formatCurrency(weekly.avgDailySpending, cur)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Per day over last 7 days
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Most Expensive Day
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-orange-600 dark:text-orange-400 mt-2">
                {weekly.mostExpensiveDay
                  ? formatCurrency(weekly.mostExpensiveDay.amount, cur)
                  : '—'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {weekly.mostExpensiveDay
                  ? `${weekly.mostExpensiveDay.label} · ${weekly.mostExpensiveDay.date}`
                  : 'No weekly spend yet'}
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Most Frequent Category
              </p>
              <p className="text-lg font-bold text-slate-900 dark:text-white mt-2 truncate">
                {weekly.mostFrequentCategory
                  ? weekly.mostFrequentCategory.category
                  : '—'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                {weekly.mostFrequentCategory
                  ? `${weekly.mostFrequentCategory.count} transactions · ${formatCurrency(weekly.mostFrequentCategory.amount, cur)}`
                  : 'Log expenses to analyze'}
              </p>
            </div>
          </div>

          {/* Weekly Bar Chart */}
          <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Daily Spending Breakdown (Last 7 Days)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-5">
              Hover any day to inspect total spending
            </p>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={weekly.dailyBreakdown}
                  margin={{ top: 8, right: 8, left: -10, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148,163,184,0.16)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="dayLabel"
                    tick={{ fontSize: 12, fill: '#94A3B8' }}
                    tickLine={false}
                    axisLine={false}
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
                      'Spent',
                    ]}
                  />
                  <Bar
                    dataKey="amount"
                    fill="#14B8A6"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Monthly KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total Monthly Income
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-2">
                {formatCurrency(monthly.totalIncome, cur)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total Monthly Expenses
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-2">
                {formatCurrency(monthly.totalExpenses, cur)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Monthly Savings
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400 mt-2">
                {formatCurrency(monthly.monthlySavings, cur)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                vs Previous Month
              </p>
              <p
                className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
                  monthly.expenseChangePct === null
                    ? 'text-slate-400'
                    : monthly.expenseChangePct > 0
                      ? 'text-orange-500'
                      : 'text-emerald-500'
                }`}
              >
                {monthly.expenseChangePct === null
                  ? '—'
                  : `${monthly.expenseChangePct > 0 ? '+' : ''}${monthly.expenseChangePct}%`}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                Last month: {formatCurrency(monthly.prevMonthExpenses, cur)}
              </p>
            </div>
          </div>

          {/* 6-Month Spending & Savings Trend Line Chart */}
          <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              6-Month Spending, Income &amp; Savings Trends
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-5">
              Compare how your expenses and savings evolve across the semester
            </p>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={multiMonth}
                  margin={{ top: 8, right: 12, left: -10, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148,163,184,0.16)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#94A3B8' }}
                    tickLine={false}
                    axisLine={false}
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
                    formatter={(val: unknown) =>
                      formatCurrency(Number(val) || 0, cur)
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    type="monotone"
                    dataKey="income"
                    name="Income"
                    stroke="#34D399"
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="expenses"
                    name="Expenses"
                    stroke="#F97316"
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="savings"
                    name="Savings"
                    stroke="#38BDF8"
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Category-Wise Breakdown Donut + Progress Bars */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
                Category Distribution
              </h2>
              {monthly.categoryTotals.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-slate-500">
                  No expenses logged this month.
                </div>
              ) : (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={monthly.categoryTotals}
                        dataKey="amount"
                        nameKey="category"
                        innerRadius={56}
                        outerRadius={86}
                        paddingAngle={2}
                        stroke="none"
                      >
                        {monthly.categoryTotals.map((c) => (
                          <Cell key={c.category} fill={c.color} />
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
              )}
            </div>

            <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
                Category-Wise Spend Table
              </h2>
              {monthly.categoryTotals.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  Start recording expenses to populate your category report.
                </p>
              ) : (
                <div className="space-y-3.5">
                  {monthly.categoryTotals.map((cat) => (
                    <div key={cat.category}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {cat.category}{' '}
                          <span className="text-slate-400 font-normal">
                            · {cat.count} tx
                          </span>
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {formatCurrency(cat.amount, cur)} ({cat.sharePct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${cat.sharePct}%`,
                            backgroundColor: cat.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
