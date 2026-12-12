'use client';

import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  TrendingUp,
  Activity,
  Loader2,
  AlertCircle,
  Calculator,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { usePocketPilot } from '../PocketPilotProvider';
import {
  computeExpensePrediction,
  computeFinancialHealthScore,
  computeMonthlySummary,
  filterTransactionsByMonth,
  formatCurrency,
  generateRuleBasedInsights,
} from '@/lib/finance-engine';
import type { AIInsightsPayload } from '@/lib/types';

export function InsightsView() {
  const { profile, transactions, budgets, goals } = usePocketPilot();
  const [aiPayload, setAiPayload] = useState<AIInsightsPayload | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const cur = profile?.currency || 'INR';
  const now = new Date();

  const summary = useMemo(
    () => (profile ? computeMonthlySummary(transactions, profile, now) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transactions, profile]
  );

  const prediction = useMemo(
    () => (profile ? computeExpensePrediction(transactions, profile, now) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transactions, profile]
  );

  const health = useMemo(
    () =>
      profile
        ? computeFinancialHealthScore(transactions, budgets, goals, profile, now)
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transactions, budgets, goals, profile]
  );

  const ruleBased = useMemo(
    () =>
      profile
        ? generateRuleBasedInsights(transactions, budgets, profile, now)
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transactions, budgets, profile]
  );

  if (!profile || !summary || !prediction || !health || !ruleBased) return null;

  const activeInsights = aiPayload || ruleBased;

  const runGeminiInsights = async () => {
    setLoadingAi(true);
    setAiError(null);

    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevExpenses = filterTransactionsByMonth(
      transactions,
      prevDate.getFullYear(),
      prevDate.getMonth()
    ).filter((t) => t.type === 'expense');

    const categoryBreakdown = summary.categoryTotals.map((c) => {
      const budgetDoc = budgets.find(
        (b) =>
          b.category === c.category &&
          b.month === now.getMonth() + 1 &&
          b.year === now.getFullYear()
      );
      const prevAmt = prevExpenses
        .filter((e) => e.category === c.category)
        .reduce((s, e) => s + e.amount, 0);
      return {
        category: c.category,
        amount: c.amount,
        budget: budgetDoc?.budget_amount,
        prevAmount: prevAmt,
        count: c.count,
      };
    });

    try {
      const res = await fetch('/api/ai/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currency: cur,
          monthlyIncome: summary.totalIncome,
          monthlyBudget: summary.budgetLimit,
          totalExpenses: summary.totalExpenses,
          prevMonthExpenses: summary.prevMonthExpenses,
          weekdayAvg: prediction.weekdayAvg,
          weekendAvg: prediction.weekendAvg,
          daysRemaining: prediction.daysRemaining,
          categoryBreakdown,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(
          data.error ||
            'AI service unavailable. Showing transparent Rule-Based Analysis below.'
        );
        setAiPayload(null);
        return;
      }
      setAiPayload(data as AIInsightsPayload);
    } catch {
      setAiError(
        'Could not connect to the AI insights route. Showing transparent Rule-Based Analysis below.'
      );
      setAiPayload(null);
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section 1: AI-Powered & Rule-Based Money-Saving Insights */}
      <section className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-teal-500" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Money-Saving Insights &amp; Spending Analysis
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Active Engine:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {activeInsights.source === 'gemini'
                  ? 'AI Financial Coach (Live Analysis)'
                  : 'Rule-Based Statistical Analyzer (Local)'}
              </strong>
              {' · '}Generated strictly from your recorded transactions.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {aiPayload && (
              <button
                type="button"
                onClick={() => {
                  setAiPayload(null);
                  setAiError(null);
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Calculator className="h-3.5 w-3.5" />
                Rule-Based View
              </button>
            )}
            <button
              type="button"
              onClick={() => void runGeminiInsights()}
              disabled={loadingAi}
              className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
            >
              {loadingAi ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Analyzing Spending...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate AI Insights
                </>
              )}
            </button>
          </div>
        </div>

        {aiError && (
          <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{aiError}</span>
          </div>
        )}

        <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800">
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {activeInsights.summary}
          </p>
          {activeInsights.savingsOpportunityAmount > 0 && (
            <div className="shrink-0 sm:text-right">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Est. Monthly Savings Opportunity
              </p>
              <p className="text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatCurrency(activeInsights.savingsOpportunityAmount, cur)}
              </p>
            </div>
          )}
        </div>

        <div className="mt-5 grid md:grid-cols-2 gap-4">
          {activeInsights.insights.map((item, idx) => (
            <div
              key={`${item.title}-${idx}`}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1222]"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                <span>
                  {item.category || 'Spending Pattern'} ·{' '}
                  <strong
                    className={
                      item.impact === 'high'
                        ? 'text-orange-500'
                        : item.impact === 'medium'
                          ? 'text-teal-500'
                          : 'text-slate-400'
                    }
                  >
                    {item.impact === 'high'
                      ? 'High Impact'
                      : item.impact === 'medium'
                        ? 'Medium Impact'
                        : 'Habit Tip'}
                  </strong>
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {item.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                {item.observation}
              </p>
              <p className="text-xs font-medium text-teal-700 dark:text-teal-300 mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
                Recommendation: {item.action}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2 & 3 Split: Month-End Expense Prediction + Financial Health Score */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Monthly Expense Prediction */}
        <section className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-cyan-500" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Monthly Expense Prediction
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Confidence: {prediction.confidence}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Statistical estimate blending linear pace and weekday/weekend rates
            </p>

            {!prediction.hasEnoughData ? (
              <div className="mt-6 p-5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  More transaction history needed
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                  {prediction.reason}
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-3.5">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Current Month Spend
                    </p>
                    <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                      {formatCurrency(prediction.currentMonthSpend, cur)}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Day {prediction.daysElapsed} of {prediction.daysInMonth}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Average Daily Spend
                    </p>
                    <p className="text-lg font-bold font-mono tabular-nums text-cyan-600 dark:text-cyan-400 mt-1">
                      {formatCurrency(prediction.avgDailySpend, cur)}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                      Wkday {formatCurrency(prediction.weekdayAvg, cur)} · Wkend{' '}
                      {formatCurrency(prediction.weekendAvg, cur)}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Predicted Month-End Spend
                    </p>
                    <p
                      className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                        prediction.projectedOverspend
                          ? 'text-orange-500'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {formatCurrency(prediction.predictedMonthEndSpend, cur)}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {prediction.daysRemaining} days left in month
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Expected Remaining Budget
                    </p>
                    <p
                      className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                        prediction.expectedRemainingBudget < 0
                          ? 'text-rose-500'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {formatCurrency(prediction.expectedRemainingBudget, cur)}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      vs {formatCurrency(profile.monthly_budget, cur)} limit
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <p className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400" />
            This projection is a statistical estimate based on your recorded spending pace and will refine automatically as you log more days.
          </p>
        </section>

        {/* Financial Health Score */}
        <section className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-emerald-500" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Financial Health Score
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Composite student budgeting discipline rating (0–100)
                </p>
              </div>
              <div className="text-right">
                <p className="text-3xl font-extrabold font-mono tabular-nums text-teal-600 dark:text-teal-400 leading-none">
                  {health.score}
                  <span className="text-sm font-normal text-slate-400">/100</span>
                </p>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-1">
                  {health.category}
                </p>
              </div>
            </div>

            {/* 5 Factors */}
            <div className="space-y-3">
              {health.factors.map((f) => {
                const pct = Math.round((f.score / f.maxScore) * 100);
                return (
                  <div key={f.label}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {f.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {f.score} / {f.maxScore}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {f.detail}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Personalized Improvement Tips */}
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                How to improve your score
              </p>
              {health.tips.map((tip) => (
                <p
                  key={tip}
                  className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-500 shrink-0 mt-0.5" />
                  <span>{tip}</span>
                </p>
              ))}
            </div>
          </div>

          <p className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400" />
            Educational budgeting metric only — not a real credit score or professional financial assessment.
          </p>
        </section>
      </div>
    </div>
  );
}
