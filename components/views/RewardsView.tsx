'use client';

import React, { useMemo, useState } from 'react';
import {
  Coins,
  Flame,
  Landmark,
  CheckCircle2,
  ArrowUpRight,
  ShieldCheck,
  AlertCircle,
  Clock,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  CalendarCheck,
  Info,
} from 'lucide-react';
import { motion } from 'motion/react';
import { usePocketPilot } from '../PocketPilotProvider';
import { formatCurrency, toISODate } from '@/lib/finance-engine';
import {
  CURRENCY_CONFIG,
  REWARD_RULES,
  type PayoutMethod,
} from '@/lib/types';

function formatShortDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function RewardsView() {
  const {
    profile,
    transactions,
    rewardClaims,
    coinRedemptions,
    totalCoinsEarned,
    totalCoinsRedeemed,
    availableCoins,
    currentStreak,
    claimDailyReward,
    redeemCoinsToBank,
    updateUserProfile,
    pushToast,
  } = usePocketPilot();

  const [editingTarget, setEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState(
    String(profile?.alert_thresholds.dailyLimit || 500)
  );
  const [claimingDate, setClaimingDate] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);

  // Bank / UPI redemption form state
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>('bank_transfer');
  const [coinsInput, setCoinsInput] = useState(String(REWARD_RULES.MIN_REDEEM_COINS));
  const [accountHolder, setAccountHolder] = useState(profile?.full_name || '');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [creditToIncome, setCreditToIncome] = useState(true);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [redeeming, setRedeeming] = useState(false);
  const [lastPayoutRef, setLastPayoutRef] = useState<string | null>(null);
  const [historyTab, setHistoryTab] = useState<'claims' | 'redemptions'>('claims');

  const currency = profile?.currency || 'INR';
  const sym = CURRENCY_CONFIG[currency].symbol;
  const dailyTarget = profile?.alert_thresholds.dailyLimit || 500;
  const todayISO = toISODate(new Date());

  // Build 7-day rolling tracker (today + last 6 days)
  const recentDays = useMemo(() => {
    const claimedMap = new Map(rewardClaims.map((c) => [c.reward_date, c]));
    const rows: Array<{
      date: string;
      isToday: boolean;
      spent: number;
      underTarget: boolean;
      claim: (typeof rewardClaims)[number] | undefined;
    }> = [];

    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = toISODate(d);
      const spent = transactions
        .filter((t) => t.type === 'expense' && t.transaction_date === iso)
        .reduce((s, t) => s + t.amount, 0);
      rows.push({
        date: iso,
        isToday: i === 0,
        spent,
        underTarget: dailyTarget > 0 && spent <= dailyTarget,
        claim: claimedMap.get(iso),
      });
    }
    return rows;
  }, [dailyTarget, rewardClaims, transactions]);

  const todayRow = recentDays[0];
  const todayPct =
    dailyTarget > 0 ? Math.min(100, Math.round((todayRow.spent / dailyTarget) * 100)) : 0;
  const todayRemaining = Math.max(0, dailyTarget - todayRow.spent);
  const nextRewardPreview = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yesterdayClaim = rewardClaims.find(
      (c) => c.reward_date === toISODate(d)
    );
    const nextStreakDay = yesterdayClaim ? yesterdayClaim.streak_day + 1 : 1;
    const bonus = Math.min(
      REWARD_RULES.MAX_STREAK_BONUS,
      (nextStreakDay - 1) * REWARD_RULES.STREAK_BONUS_STEP
    );
    return {
      total: REWARD_RULES.BASE_DAILY_COINS + bonus,
      bonus,
      nextStreakDay,
    };
  }, [rewardClaims]);

  const minCoins = REWARD_RULES.MIN_REDEEM_COINS;
  const targetProgressPct = Math.min(
    100,
    Math.round((availableCoins / minCoins) * 100)
  );
  const coinsNeeded = Math.max(0, minCoins - availableCoins);
  const canRedeem = availableCoins >= minCoins;

  const parsedCoins = Math.max(0, Math.floor(Number(coinsInput) || 0));
  const cashPreview =
    Math.round((parsedCoins / REWARD_RULES.COINS_PER_UNIT) * 100) / 100;
  const availableCashValue =
    Math.round((availableCoins / REWARD_RULES.COINS_PER_UNIT) * 100) / 100;

  if (!profile) return null;

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(targetInput);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      pushToast({
        title: 'Invalid Target',
        description: 'Enter a daily spending target greater than 0.',
        variant: 'warning',
      });
      return;
    }
    await updateUserProfile({
      alert_thresholds: {
        ...profile.alert_thresholds,
        dailyLimit: Math.round(numeric),
      },
    });
    pushToast({
      title: 'Daily Target Updated',
      description: `Stay under ${formatCurrency(Math.round(numeric), currency)} per day to earn coins.`,
      variant: 'success',
    });
    setEditingTarget(false);
  };

  const handleClaim = async (dateISO: string) => {
    setClaimError(null);
    setClaimingDate(dateISO);
    try {
      await claimDailyReward(dateISO);
    } catch (err: unknown) {
      setClaimError(
        err instanceof Error ? err.message : 'Unable to claim daily coins.'
      );
    } finally {
      setClaimingDate(null);
    }
  };

  const handleRedeemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRedeemError(null);
    setLastPayoutRef(null);

    if (parsedCoins < minCoins) {
      setRedeemError(`Minimum redemption is ${minCoins} coins.`);
      return;
    }
    if (parsedCoins > availableCoins) {
      setRedeemError(`You only have ${availableCoins} coins available.`);
      return;
    }

    if (payoutMethod === 'bank_transfer') {
      const a1 = accountNumber.replace(/\D/g, '');
      const a2 = confirmAccountNumber.replace(/\D/g, '');
      if (a1 !== a2) {
        setRedeemError('Bank account numbers do not match.');
        return;
      }
    }

    setRedeeming(true);
    try {
      const record = await redeemCoinsToBank({
        coins: parsedCoins,
        payoutMethod,
        accountHolderName: accountHolder,
        bankName,
        accountNumber,
        ifscCode,
        upiId,
        creditToIncome,
      });
      setLastPayoutRef(record.reference_id);
      setAccountNumber('');
      setConfirmAccountNumber('');
      setCoinsInput(String(minCoins));
      setHistoryTab('redemptions');
    } catch (err: unknown) {
      setRedeemError(
        err instanceof Error ? err.message : 'Could not submit bank redemption.'
      );
    } finally {
      setRedeeming(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Available Coins
            </span>
            <div className="h-9 w-9 rounded-xl bg-amber-500/12 text-amber-500 flex items-center justify-center">
              <Coins className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {availableCoins.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Cash value:{' '}
            <span className="font-semibold text-teal-600 dark:text-teal-400 font-mono tabular-nums">
              {formatCurrency(availableCashValue, currency)}
            </span>{' '}
            ({REWARD_RULES.COINS_PER_UNIT} coins = {sym}1)
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.04 }}
          className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Under-Budget Streak
            </span>
            <div className="h-9 w-9 rounded-xl bg-orange-500/12 text-orange-500 flex items-center justify-center">
              <Flame className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {currentStreak} day{currentStreak === 1 ? '' : 's'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Next claim earns{' '}
            <span className="font-semibold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
              +{nextRewardPreview.total} coins
            </span>{' '}
            {nextRewardPreview.bonus > 0 ? `(+${nextRewardPreview.bonus} bonus)` : ''}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Redemption Goal
            </span>
            <div className="h-9 w-9 rounded-xl bg-teal-500/12 text-teal-500 flex items-center justify-center">
              <Landmark className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {targetProgressPct}%
          </p>
          <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-400 transition-all duration-300"
              style={{ width: `${targetProgressPct}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {canRedeem
              ? 'Target reached — Bank payout unlocked!'
              : `${coinsNeeded} more coins to unlock ${minCoins}-coin payout`}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Lifetime Redeemed
            </span>
            <div className="h-9 w-9 rounded-xl bg-sky-500/12 text-sky-500 flex items-center justify-center">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatCurrency(
              totalCoinsRedeemed / REWARD_RULES.COINS_PER_UNIT,
              currency
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {totalCoinsRedeemed.toLocaleString('en-IN')} /{' '}
            {totalCoinsEarned.toLocaleString('en-IN')} total earned
          </p>
        </motion.div>
      </div>

      {/* Main 2-Column Interactive Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Daily Target Tracker + Claiming */}
        <div className="lg:col-span-7 space-y-6">
          {/* Today's Challenge Card */}
          <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  Today&apos;s Daily Target Challenge
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Keep daily expenses at or under your target to earn{' '}
                  {REWARD_RULES.BASE_DAILY_COINS} base coins + streak bonuses up to{' '}
                  {REWARD_RULES.BASE_DAILY_COINS + REWARD_RULES.MAX_STREAK_BONUS}{' '}
                  coins/day.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTargetInput(String(dailyTarget));
                  setEditingTarget((v) => !v);
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Edit Target
              </button>
            </div>

            {editingTarget && (
              <form
                onSubmit={handleSaveTarget}
                className="mt-4 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3"
              >
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Daily Target ({sym})
                </label>
                <input
                  type="number"
                  min={1}
                  step="10"
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  className="w-32 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                  required
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold transition-colors"
                >
                  Save Target
                </button>
              </form>
            )}

            {/* Today's Spending Meter */}
            <div className="mt-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Spent Today ({formatShortDate(todayISO)})
                  </p>
                  <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {formatCurrency(todayRow.spent, currency)}{' '}
                    <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
                      / {formatCurrency(dailyTarget, currency)}
                    </span>
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    todayRow.underTarget
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {todayRow.underTarget
                    ? `${formatCurrency(todayRemaining, currency)} under target`
                    : `${formatCurrency(todayRow.spent - dailyTarget, currency)} over target`}
                </span>
              </div>

              <div className="mt-3 h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    todayRow.underTarget
                      ? 'bg-gradient-to-r from-teal-500 to-emerald-400'
                      : 'bg-gradient-to-r from-orange-500 to-rose-500'
                  }`}
                  style={{ width: `${todayPct}%` }}
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  {todayRow.claim ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                      <CheckCircle2 className="h-4 w-4" />
                      Claimed +{todayRow.claim.coins_earned} coins today
                    </span>
                  ) : todayRow.underTarget ? (
                    <span>
                      Eligible now for{' '}
                      <strong className="text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                        +{nextRewardPreview.total} coins
                      </strong>
                    </span>
                  ) : (
                    <span>
                      Today&apos;s expenses passed your daily target — tomorrow resets your chance to earn coins.
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={
                    Boolean(todayRow.claim) ||
                    !todayRow.underTarget ||
                    claimingDate === todayISO
                  }
                  onClick={() => void handleClaim(todayISO)}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-200 dark:disabled:bg-slate-800 text-slate-950 disabled:text-slate-500 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Coins className="h-3.5 w-3.5" />
                  {todayRow.claim
                    ? 'Claimed Today'
                    : claimingDate === todayISO
                      ? 'Claiming...'
                      : `Claim +${nextRewardPreview.total} Coins`}
                </button>
              </div>
            </div>

            {claimError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2 text-xs text-rose-600 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{claimError}</span>
              </div>
            )}

            {/* 7-Day Eligibility Check-In */}
            <div className="mt-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <CalendarCheck className="h-3.5 w-3.5 text-teal-500" />
                  Last 7 Days Budget Check-In
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Missed claiming a qualifying day? Claim it below.
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                {recentDays.map((day) => (
                  <div
                    key={day.date}
                    className="px-4 py-3 flex items-center justify-between gap-3 bg-white dark:bg-[#0F172A] hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {formatShortDate(day.date)}
                        {day.isToday && (
                          <span className="ml-2 text-[11px] font-medium text-teal-600 dark:text-teal-400">
                            Today
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                        Spent {formatCurrency(day.spent, currency)} / Target{' '}
                        {formatCurrency(dailyTarget, currency)}
                      </p>
                    </div>

                    <div className="shrink-0">
                      {day.claim ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                          <CheckCircle2 className="h-3.5 w-3.5" />+
                          {day.claim.coins_earned} coins
                        </span>
                      ) : day.underTarget ? (
                        <button
                          type="button"
                          disabled={claimingDate === day.date}
                          onClick={() => void handleClaim(day.date)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-semibold transition-colors"
                        >
                          {claimingDate === day.date ? 'Claiming...' : 'Claim Coins'}
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-rose-500">
                          Over target
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Reward & Payout History */}
          <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Rewards Ledger
              </h2>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setHistoryTab('claims')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    historyTab === 'claims'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Earned ({rewardClaims.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTab('redemptions')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    historyTab === 'redemptions'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Bank Payouts ({coinRedemptions.length})
                </button>
              </div>
            </div>

            {historyTab === 'claims' ? (
              rewardClaims.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  No daily coin rewards claimed yet. Stay under your daily target to earn your first 50 coins!
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {rewardClaims.map((claim) => (
                    <div
                      key={claim.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          Under-Budget Reward · {formatShortDate(claim.reward_date)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                          Spent {formatCurrency(claim.spent_amount, currency)} of{' '}
                          {formatCurrency(claim.daily_target, currency)} · Day{' '}
                          {claim.streak_day} streak
                        </p>
                      </div>
                      <span className="text-xs font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 shrink-0">
                        +{claim.coins_earned} coins
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : coinRedemptions.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                No bank account redemptions yet. Reach {minCoins} coins to request your first transfer.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {coinRedemptions.map((item) => (
                  <div
                    key={item.id}
                    className="py-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          {item.payout_method === 'bank_transfer'
                            ? `${item.bank_name || 'Bank Account'} (${item.masked_account || '••••'})`
                            : `UPI · ${item.upi_id}`}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                            item.status === 'completed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {item.status === 'completed' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {item.status === 'completed' ? 'Completed' : 'Processing'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                        Ref: {item.reference_id} · {item.account_holder_name}
                        {item.ifsc_code ? ` · ${item.ifsc_code}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400">
                        {formatCurrency(item.cash_amount, item.currency)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        -{item.coins_redeemed} coins
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Redeem Coins to Bank Account */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 sticky top-20">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-teal-500" />
                  Redeem to Bank Account
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Unlock bank or UPI redemption once you reach{' '}
                  <strong className="text-slate-800 dark:text-slate-200 font-mono tabular-nums">
                    {minCoins} coins
                  </strong>{' '}
                  ({formatCurrency(minCoins / REWARD_RULES.COINS_PER_UNIT, currency)}).
                </p>
              </div>
            </div>

            {/* Target Milestone Bar */}
            <div className="mt-4 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Redemption Target
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                  {availableCoins} / {minCoins} coins
                </span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-teal-400 transition-all duration-300"
                  style={{ width: `${targetProgressPct}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                {canRedeem
                  ? `You can redeem up to ${availableCoins} coins (${formatCurrency(availableCashValue, currency)}) right now.`
                  : `Earn ${coinsNeeded} more coins by staying under your daily target to unlock bank transfers.`}
              </p>
            </div>

            {lastPayoutRef && (
              <div className="mt-4 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Payout Request Confirmed</p>
                  <p className="mt-0.5">
                    Reference ID:{' '}
                    <span className="font-mono font-bold">{lastPayoutRef}</span>.
                    Track status in the Bank Payouts ledger.
                  </p>
                </div>
              </div>
            )}

            {redeemError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2 text-xs text-rose-600 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{redeemError}</span>
              </div>
            )}

            <form onSubmit={handleRedeemSubmit} className="mt-4 space-y-4">
              {/* Payout Method Selector */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => {
                    setPayoutMethod('bank_transfer');
                    setRedeemError(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                    payoutMethod === 'bank_transfer'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Bank Account (IMPS/NEFT)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPayoutMethod('upi');
                    setRedeemError(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                    payoutMethod === 'upi'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Instant UPI ID
                </button>
              </div>

              {/* Coins Amount + Quick Presets */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Coins to Redeem
                  </label>
                  <span className="text-xs font-mono tabular-nums font-semibold text-teal-600 dark:text-teal-400">
                    = {formatCurrency(cashPreview, currency)}
                  </span>
                </div>
                <input
                  type="number"
                  min={minCoins}
                  max={Math.max(minCoins, availableCoins)}
                  step={10}
                  value={coinsInput}
                  onChange={(e) => setCoinsInput(e.target.value)}
                  disabled={!canRedeem}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 disabled:opacity-60"
                  required
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  {[500, 1000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={availableCoins < preset}
                      onClick={() => setCoinsInput(String(preset))}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                    >
                      {preset} coins ({formatCurrency(preset / REWARD_RULES.COINS_PER_UNIT, currency)})
                    </button>
                  ))}
                  {canRedeem && (
                    <button
                      type="button"
                      onClick={() => setCoinsInput(String(availableCoins))}
                      className="px-2.5 py-1 rounded-lg border border-teal-500/40 bg-teal-500/10 text-[11px] font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20"
                    >
                      Max ({availableCoins})
                    </button>
                  )}
                </div>
              </div>

              {/* Account Holder Name */}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Account Holder Name
                </label>
                <input
                  type="text"
                  value={accountHolder}
                  onChange={(e) => setAccountHolder(e.target.value)}
                  placeholder="Full name as on bank account"
                  disabled={!canRedeem}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 disabled:opacity-60"
                  required
                />
              </div>

              {payoutMethod === 'bank_transfer' ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Bank Name
                    </label>
                    <input
                      type="text"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="e.g. State Bank of India, HDFC Bank"
                      disabled={!canRedeem}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 disabled:opacity-60"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Account Number
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        autoComplete="off"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="9-18 digits"
                        disabled={!canRedeem}
                        className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 disabled:opacity-60"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Confirm Account No.
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={confirmAccountNumber}
                        onChange={(e) => setConfirmAccountNumber(e.target.value)}
                        placeholder="Re-enter digits"
                        disabled={!canRedeem}
                        className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 disabled:opacity-60"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      IFSC Code
                    </label>
                    <input
                      type="text"
                      value={ifscCode}
                      onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                      placeholder="e.g. SBIN0001234"
                      maxLength={11}
                      disabled={!canRedeem}
                      className="w-full px-3.5 py-2.5 text-sm font-mono uppercase rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 disabled:opacity-60"
                      required
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    UPI ID
                  </label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="e.g. studentname@okaxis"
                    disabled={!canRedeem}
                    className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 disabled:opacity-60"
                    required
                  />
                </div>
              )}

              <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={creditToIncome}
                  onChange={(e) => setCreditToIncome(e.target.checked)}
                  disabled={!canRedeem}
                  className="mt-0.5 rounded border-slate-300 dark:border-slate-700 text-teal-500 focus:ring-teal-500"
                />
                <span>
                  Also record redeemed payout in my Pocket Money / Income ledger
                </span>
              </label>

              <button
                type="submit"
                disabled={!canRedeem || redeeming}
                className="w-full py-2.5 px-4 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:bg-slate-200 dark:disabled:bg-slate-800 text-slate-950 disabled:text-slate-500 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {redeeming
                  ? 'Submitting Payout...'
                  : canRedeem
                    ? `Redeem ${formatCurrency(cashPreview, currency)} to Bank`
                    : `Reach ${minCoins} Coins to Unlock`}
                <ArrowUpRight className="h-4 w-4" />
              </button>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <p className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                  <ShieldCheck className="h-3.5 w-3.5 text-teal-500 shrink-0" />
                  Account Privacy Protection
                </p>
                <p>
                  Only the last 4 digits of your account number (e.g. ••••1234) and IFSC are saved in your payout history.
                </p>
                <p className="flex items-start gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                  <Info className="h-3.5 w-3.5 text-sky-500 shrink-0 mt-0.5" />
                  <span>
                    Redemptions create a verified payout request record with a reference ID; connect a live banking payout API (e.g., RazorpayX/Cashfree) for automated settlement in production.
                  </span>
                </p>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
