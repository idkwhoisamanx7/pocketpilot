'use client';

import React, { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Wallet, TrendingUp, Scale } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { usePocketPilot } from '../PocketPilotProvider';
import { CategoryIcon } from '../CategoryIcon';
import { ConfirmDialog } from '../ConfirmDialog';
import {
  computeMonthlySummary,
  computeMultiMonthTrends,
  formatCurrency,
} from '@/lib/finance-engine';
import { INCOME_CATEGORIES, type Transaction } from '@/lib/types';

interface IncomeViewProps {
  onAddIncome: () => void;
  onEditTransaction: (tx: Transaction) => void;
}

export function IncomeView({ onAddIncome, onEditTransaction }: IncomeViewProps) {
  const { profile, transactions, deleteTransaction } = usePocketPilot();
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);

  const cur = profile?.currency || 'INR';

  const incomeTx = useMemo(
    () =>
      transactions
        .filter((t) => t.type === 'income')
        .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date)),
    [transactions]
  );

  const summary = useMemo(
    () => (profile ? computeMonthlySummary(transactions, profile) : null),
    [transactions, profile]
  );

  const trends = useMemo(
    () => (profile ? computeMultiMonthTrends(transactions, profile, 6) : []),
    [transactions, profile]
  );

  const sourceTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of incomeTx) {
      map.set(tx.category, (map.get(tx.category) || 0) + tx.amount);
    }
    return INCOME_CATEGORIES.map((cat) => ({
      category: cat,
      amount: map.get(cat) || 0,
    })).filter((item) => item.amount > 0);
  }, [incomeTx]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteTransaction(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  if (!profile || !summary) return null;

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Available Money This Month
            </span>
            <Wallet className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-3">
            {formatCurrency(summary.totalIncome, cur)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Pocket money, family transfers, scholarships &amp; gigs
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Spent vs Available
            </span>
            <Scale className="h-4 w-4 text-cyan-500" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-3">
            {summary.totalIncome > 0
              ? `${Math.round((summary.totalExpenses / summary.totalIncome) * 100)}%`
              : '0%'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {formatCurrency(summary.totalExpenses, cur)} spent out of{' '}
            {formatCurrency(summary.totalIncome, cur)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Net Monthly Surplus
            </span>
            <TrendingUp className="h-4 w-4 text-teal-500" />
          </div>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-3 ${
              summary.remainingBalance >= 0
                ? 'text-teal-600 dark:text-teal-400'
                : 'text-rose-500'
            }`}
          >
            {formatCurrency(summary.remainingBalance, cur)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {summary.savingsRate}% monthly savings rate
          </p>
        </div>
      </div>

      {/* Income vs Expense Chart + Source Breakdown */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Income vs Expenses (Last 6 Months)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Compare total money received against monthly spending
              </p>
            </div>
            <button
              type="button"
              onClick={onAddIncome}
              className="px-3.5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add Income
            </button>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={trends}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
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
                <Bar
                  dataKey="income"
                  name="Income"
                  fill="#34D399"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="expenses"
                  name="Expenses"
                  fill="#38BDF8"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            All-Time Funding Sources
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Breakdown of recorded pocket money &amp; earnings
          </p>

          {sourceTotals.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              Record your pocket money, scholarship, or part-time income to see sources here.
            </p>
          ) : (
            <div className="space-y-3.5">
              {sourceTotals.map((src) => (
                <div
                  key={src.category}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CategoryIcon
                      category={src.category}
                      type="income"
                      size="sm"
                    />
                    <span className="text-sm text-slate-700 dark:text-slate-200 truncate">
                      {src.category}
                    </span>
                  </div>
                  <span className="text-sm font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                    +{formatCurrency(src.amount, cur)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Income History Table */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Income &amp; Pocket Money History
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {incomeTx.length} recorded entr{incomeTx.length === 1 ? 'y' : 'ies'}
            </p>
          </div>
        </div>

        {incomeTx.length === 0 ? (
          <div className="py-14 text-center px-4">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              No income entries logged yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Add monthly pocket money, family support, scholarships, or freelance earnings.
            </p>
            <button
              type="button"
              onClick={onAddIncome}
              className="mt-4 px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" /> Record Pocket Money
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/40">
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Date</th>
                  <th className="py-3 px-4 hidden md:table-cell">Method</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {incomeTx.map((tx) => (
                  <tr
                    key={tx.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <CategoryIcon
                          category={tx.category}
                          type="income"
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate max-w-[240px]">
                            {tx.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {tx.category}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                      {tx.transaction_date}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 hidden md:table-cell">
                      {tx.payment_method}
                    </td>
                    <td className="py-3 px-4 text-right text-sm font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                      +{formatCurrency(tx.amount, cur)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditTransaction(tx)}
                          className="p-2 rounded-lg text-slate-400 hover:text-teal-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label={`Edit ${tx.title}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(tx)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label={`Delete ${tx.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Income Record"
        description={`Remove "${deleteTarget?.title}" (${formatCurrency(deleteTarget?.amount || 0, cur)}) from your pocket money history?`}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}
