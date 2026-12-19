'use client';

import React, { useState } from 'react';
import { Wallet, ShieldCheck, PiggyBank, ArrowRight, Coins } from 'lucide-react';
import { motion } from 'motion/react';
import { usePocketPilot } from './PocketPilotProvider';
import { CURRENCY_CONFIG, type CurrencyCode } from '@/lib/types';
import { toISODate } from '@/lib/finance-engine';

export function OnboardingModal() {
  const { profile, updateUserProfile, addTransaction, pushToast } = usePocketPilot();
  const [currency, setCurrency] = useState<CurrencyCode>(
    profile?.currency || 'INR'
  );
  const [monthlyIncome, setMonthlyIncome] = useState('10000');
  const [monthlyBudget, setMonthlyBudget] = useState('7500');
  const [savingsTarget, setSavingsTarget] = useState('0');
  const [dailyLimit, setDailyLimit] = useState('500');
  const [logInitialIncome, setLogInitialIncome] = useState(true);
  const [saving, setSaving] = useState(false);

  if (!profile || profile.onboarding_completed) return null;

  const sym = CURRENCY_CONFIG[currency].symbol;

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    const incomeNum = Math.max(0, Number(monthlyIncome) || 0);
    const budgetNum = Math.max(0, Number(monthlyBudget) || 0);
    const savingsNum = Math.max(0, Number(savingsTarget) || 0);
    const dailyNum = Math.max(0, Number(dailyLimit) || 0);

    setSaving(true);
    try {
      await updateUserProfile({
        currency,
        monthly_income: incomeNum,
        monthly_budget: budgetNum,
        savings_target: savingsNum,
        onboarding_completed: true,
        alert_thresholds: {
          ...profile.alert_thresholds,
          dailyLimit: dailyNum,
        },
      });

      if (logInitialIncome && incomeNum > 0) {
        await addTransaction({
          title: 'Monthly Pocket Money',
          amount: incomeNum,
          type: 'income',
          category: 'Monthly Pocket Money',
          payment_method: 'UPI',
          description: 'Initial monthly pocket money from onboarding setup',
          transaction_date: toISODate(new Date()),
        });
      }

      pushToast({
        title: 'PocketPilot Ready',
        description: 'Your monthly budget and alerts are configured.',
        variant: 'success',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Configure your monthly pocket money and budget"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="px-6 pt-6 pb-4 border-b border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-teal-600 dark:text-teal-400">
            First-Time Setup
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
            Personalize your student budget
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Set your monthly pocket money, spending cap, and savings goal. You can adjust these anytime in Settings.
          </p>
        </div>

        <form onSubmit={handleComplete} className="p-6 space-y-5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Preferred Currency
            </label>
            <div className="grid grid-cols-4 gap-2">
              {(['INR', 'USD', 'EUR', 'GBP'] as CurrencyCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                    currency === code
                      ? 'bg-teal-500/15 border-teal-500 text-teal-600 dark:text-teal-300'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span>{CURRENCY_CONFIG[code].symbol}</span>
                  <span>{code}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                <Wallet className="h-3.5 w-3.5 text-teal-500" />
                Monthly Pocket Money ({sym})
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={monthlyIncome}
                onChange={(e) => setMonthlyIncome(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                required
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-cyan-500" />
                Monthly Spending Limit ({sym})
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                required
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                <PiggyBank className="h-3.5 w-3.5 text-emerald-500" />
                Monthly Savings Target ({sym}){' '}
                <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="0"
                value={savingsTarget}
                onChange={(e) => setSavingsTarget(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                <Coins className="h-3.5 w-3.5 text-amber-500" />
                Daily Alert Limit ({sym})
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={dailyLimit}
                onChange={(e) => setDailyLimit(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={logInitialIncome}
              onChange={(e) => setLogInitialIncome(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-500 focus:ring-teal-500"
            />
            Record my monthly pocket money as an income entry for this month
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 px-4 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            {saving ? 'Saving preferences...' : 'Launch My Dashboard'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </motion.div>
    </div>
  );
}
