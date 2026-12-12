'use client';

import React, { useMemo, useState } from 'react';
import {
  Save,
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  Trash2,
  SlidersHorizontal,
} from 'lucide-react';
import { usePocketPilot } from '../PocketPilotProvider';
import { CategoryIcon } from '../CategoryIcon';
import {
  computeMonthlySummary,
  computeMultiMonthTrends,
  formatCurrency,
} from '@/lib/finance-engine';
import {
  CURRENCY_CONFIG,
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
} from '@/lib/types';

export function BudgetsView() {
  const {
    profile,
    transactions,
    budgets,
    updateUserProfile,
    upsertCategoryBudget,
    deleteCategoryBudget,
    pushToast,
  } = usePocketPilot();

  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const curYear = now.getFullYear();
  const cur = profile?.currency || 'INR';
  const sym = CURRENCY_CONFIG[cur].symbol;

  const [monthlyLimitInput, setMonthlyLimitInput] = useState(
    String(profile?.monthly_budget || 0)
  );
  const [warnPct, setWarnPct] = useState(
    String(profile?.alert_thresholds.warning ?? 70)
  );
  const [critPct, setCritPct] = useState(
    String(profile?.alert_thresholds.critical ?? 90)
  );
  const [overPct, setOverPct] = useState(
    String(profile?.alert_thresholds.exceeded ?? 100)
  );
  const [dailyLimit, setDailyLimit] = useState(
    String(profile?.alert_thresholds.dailyLimit ?? 500)
  );
  const [savingGlobal, setSavingGlobal] = useState(false);

  const [editingCat, setEditingCat] = useState<ExpenseCategory | null>(null);
  const [catAmountInput, setCatAmountInput] = useState('');

  const summary = useMemo(
    () => (profile ? computeMonthlySummary(transactions, profile, now) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transactions, profile]
  );

  const history = useMemo(
    () => (profile ? computeMultiMonthTrends(transactions, profile, 4) : []),
    [transactions, profile]
  );

  if (!profile || !summary) return null;

  const handleSaveMonthlyAndThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = Math.max(0, Number(monthlyLimitInput) || 0);
    const w = Math.min(95, Math.max(30, Number(warnPct) || 70));
    const c = Math.min(99, Math.max(w + 5, Number(critPct) || 90));
    const o = Math.max(c + 1, Number(overPct) || 100);
    const dLim = Math.max(0, Number(dailyLimit) || 0);

    setSavingGlobal(true);
    try {
      await updateUserProfile({
        monthly_budget: limit,
        alert_thresholds: {
          warning: w,
          critical: c,
          exceeded: o,
          dailyLimit: dLim,
        },
      });
      pushToast({
        title: 'Budget Preferences Saved',
        description: `Monthly cap ${formatCurrency(limit, cur)} · Alerts at ${w}% / ${c}% / ${o}%.`,
        variant: 'success',
      });
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleSaveCategoryBudget = async (cat: ExpenseCategory) => {
    const val = Math.max(0, Number(catAmountInput) || 0);
    await upsertCategoryBudget(cat, val, curMonth, curYear);
    setEditingCat(null);
    setCatAmountInput('');
  };

  return (
    <div className="space-y-6">
      {/* Overall Monthly Cap + Customizable Alert Thresholds */}
      <form
        onSubmit={handleSaveMonthlyAndThresholds}
        className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-teal-500" />
              Monthly Spending Limit &amp; Alert Thresholds
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Customize when PocketPilot triggers mild warnings, prominent alerts, and overspending notices.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingGlobal}
            className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {savingGlobal ? 'Saving...' : 'Save Limits'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Monthly Cap ({sym})
            </label>
            <input
              type="number"
              min="0"
              value={monthlyLimitInput}
              onChange={(e) => setMonthlyLimitInput(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Daily Spend Alert ({sym})
            </label>
            <input
              type="number"
              min="0"
              value={dailyLimit}
              onChange={(e) => setDailyLimit(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Mild Warning (%)
            </label>
            <input
              type="number"
              min="30"
              max="95"
              value={warnPct}
              onChange={(e) => setWarnPct(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Prominent Alert (%)
            </label>
            <input
              type="number"
              min="40"
              max="99"
              value={critPct}
              onChange={(e) => setCritPct(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Overspent (%)
            </label>
            <input
              type="number"
              min="80"
              max="200"
              value={overPct}
              onChange={(e) => setOverPct(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
            />
          </div>
        </div>
      </form>

      {/* Category-Specific Budgets Grid */}
      <div>
        <div className="mb-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Category Budgets —{' '}
            {now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track spent vs remaining per category with automatic threshold warnings.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {EXPENSE_CATEGORIES.map((meta) => {
            const budgetDoc = budgets.find(
              (b) =>
                b.category === meta.name &&
                b.month === curMonth &&
                b.year === curYear
            );
            const limit = budgetDoc?.budget_amount || 0;
            const spent =
              summary.categoryTotals.find((c) => c.category === meta.name)
                ?.amount || 0;
            const remaining = limit - spent;
            const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;

            const status =
              limit <= 0
                ? 'none'
                : pct >= profile.alert_thresholds.exceeded
                  ? 'exceeded'
                  : pct >= profile.alert_thresholds.critical
                    ? 'critical'
                    : pct >= profile.alert_thresholds.warning
                      ? 'warning'
                      : 'ok';

            const isEditing = editingCat === meta.name;

            return (
              <div
                key={meta.name}
                className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <CategoryIcon category={meta.name} size="md" />
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {meta.name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {limit > 0
                            ? `Budget: ${formatCurrency(limit, cur)}`
                            : 'No limit set'}
                        </p>
                      </div>
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCat(meta.name);
                            setCatAmountInput(limit > 0 ? String(limit) : '');
                          }}
                          className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline px-2 py-1"
                        >
                          {limit > 0 ? 'Edit' : 'Set Cap'}
                        </button>
                        {budgetDoc && (
                          <button
                            type="button"
                            onClick={() => void deleteCategoryBudget(budgetDoc.id)}
                            className="p-1 text-slate-400 hover:text-rose-500"
                            aria-label={`Remove ${meta.name} budget`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="mt-4 flex items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        value={catAmountInput}
                        onChange={(e) => setCatAmountInput(e.target.value)}
                        placeholder={`Amount (${sym})`}
                        className="flex-1 px-3 py-2 text-xs font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveCategoryBudget(meta.name)}
                        className="px-3 py-2 rounded-xl bg-teal-500 text-slate-950 text-xs font-semibold"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCat(null)}
                        className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-500"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-2">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                        <span className="text-slate-600 dark:text-slate-300">
                          Spent: {formatCurrency(spent, cur)}
                        </span>
                        {limit > 0 && (
                          <span
                            className={
                              remaining < 0
                                ? 'text-rose-500 font-semibold'
                                : 'text-slate-500 dark:text-slate-400'
                            }
                          >
                            {remaining >= 0
                              ? `Left: ${formatCurrency(remaining, cur)}`
                              : `Over: ${formatCurrency(Math.abs(remaining), cur)}`}
                          </span>
                        )}
                      </div>

                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            status === 'exceeded'
                              ? 'bg-rose-500'
                              : status === 'critical'
                                ? 'bg-orange-500'
                                : status === 'warning'
                                  ? 'bg-amber-400'
                                  : 'bg-teal-500'
                          }`}
                          style={{
                            width: `${limit > 0 ? Math.min(100, pct) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
                  {status === 'exceeded' && (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-400">
                      <AlertOctagon className="h-3.5 w-3.5" />
                      Overspending ({pct}%)
                    </span>
                  )}
                  {status === 'critical' && (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-orange-600 dark:text-orange-400">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Prominent Alert ({pct}%)
                    </span>
                  )}
                  {status === 'warning' && (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Mild Warning ({pct}%)
                    </span>
                  )}
                  {status === 'ok' && (
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Within Limit ({pct}%)
                    </span>
                  )}
                  {status === 'none' && (
                    <span className="text-slate-400">
                      Set a cap to track alerts
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Budget History Comparison */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Monthly Budget History
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
          Compare your monthly spending against your current {formatCurrency(profile.monthly_budget, cur)} limit.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4">Month</th>
                <th className="py-2.5 px-4 text-right">Income</th>
                <th className="py-2.5 px-4 text-right">Spent</th>
                <th className="py-2.5 px-4 text-right">Budget Cap</th>
                <th className="py-2.5 pl-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {history.map((row) => {
                const over =
                  profile.monthly_budget > 0 &&
                  row.expenses > profile.monthly_budget;
                return (
                  <tr key={row.monthKey}>
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">
                      {row.label}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {formatCurrency(row.income, cur)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(row.expenses, cur)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatCurrency(profile.monthly_budget, cur)}
                    </td>
                    <td className="py-3 pl-4 text-right text-xs font-semibold">
                      {row.expenses === 0 ? (
                        <span className="text-slate-400">No Data</span>
                      ) : over ? (
                        <span className="text-rose-500">Over Budget</span>
                      ) : (
                        <span className="text-emerald-500">Under Budget</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
