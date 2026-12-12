'use client';

import React, { useMemo, useState } from 'react';
import {
  Target,
  Plus,
  Pencil,
  Trash2,
  X,
  Calendar,
  CheckCircle2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePocketPilot } from '../PocketPilotProvider';
import { ConfirmDialog } from '../ConfirmDialog';
import { computeMonthlySummary, formatCurrency } from '@/lib/finance-engine';
import { CURRENCY_CONFIG, type SavingsGoal } from '@/lib/types';

export function GoalsView() {
  const {
    profile,
    transactions,
    goals,
    addSavingsGoal,
    updateSavingsGoal,
    contributeToGoal,
    deleteSavingsGoal,
  } = usePocketPilot();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [saving, setSaving] = useState(false);

  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<SavingsGoal | null>(null);

  const cur = profile?.currency || 'INR';
  const sym = CURRENCY_CONFIG[cur].symbol;

  const summary = useMemo(
    () => (profile ? computeMonthlySummary(transactions, profile) : null),
    [transactions, profile]
  );

  const totalSaved = useMemo(
    () => goals.reduce((s, g) => s + g.current_amount, 0),
    [goals]
  );
  const totalTarget = useMemo(
    () => goals.reduce((s, g) => s + g.target_amount, 0),
    [goals]
  );

  const openCreate = () => {
    setEditingGoal(null);
    setTitle('');
    setTargetAmount('');
    setCurrentAmount('0');
    const defDate = new Date();
    defDate.setMonth(defDate.getMonth() + 3);
    setTargetDate(defDate.toISOString().slice(0, 10));
    setModalOpen(true);
  };

  const openEdit = (g: SavingsGoal) => {
    setEditingGoal(g);
    setTitle(g.title);
    setTargetAmount(String(g.target_amount));
    setCurrentAmount(String(g.current_amount));
    setTargetDate(g.target_date);
    setModalOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetNum = Number(targetAmount);
    const currentNum = Math.max(0, Number(currentAmount) || 0);
    if (!title.trim() || !Number.isFinite(targetNum) || targetNum <= 0) return;

    setSaving(true);
    try {
      if (editingGoal) {
        await updateSavingsGoal(editingGoal.id, {
          title: title.trim(),
          target_amount: targetNum,
          current_amount: currentNum,
          target_date: targetDate,
        });
      } else {
        await addSavingsGoal({
          title: title.trim(),
          target_amount: targetNum,
          current_amount: currentNum,
          target_date: targetDate,
        });
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribGoal) return;
    const amt = Number(contribAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    await contributeToGoal(contribGoal.id, amt);
    setContribGoal(null);
    setContribAmount('');
  };

  const estimateCompletion = (goal: SavingsGoal): string => {
    const remaining = goal.target_amount - goal.current_amount;
    if (remaining <= 0) return 'Completed';
    const monthlyRate =
      summary && summary.monthlySavings > 0
        ? summary.monthlySavings
        : profile?.savings_target || 0;
    if (monthlyRate <= 0) return 'Add savings pace to estimate';

    const monthsNeeded = Math.ceil(remaining / (monthlyRate / Math.max(1, goals.length)));
    if (monthsNeeded > 60) return '5+ years at current pace';
    const est = new Date();
    est.setMonth(est.getMonth() + monthsNeeded);
    return est.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  };

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-8">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Total Saved Across Goals
            </p>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
              {formatCurrency(totalSaved, cur)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Combined Target
            </p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {formatCurrency(totalTarget, cur)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Overall Progress
            </p>
            <p className="text-2xl font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400 mt-1">
              {totalTarget > 0
                ? `${Math.min(100, Math.round((totalSaved / totalTarget) * 100))}%`
                : '0%'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          New Savings Goal
        </button>
      </div>

      {/* Goals Grid */}
      {goals.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 py-16 px-4 text-center">
          <Target className="h-8 w-8 text-teal-500 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            No savings goals yet
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            Create a goal for a laptop, study headphones, semester trip, or an emergency fund and track every rupee you set aside.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-4 px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Create First Goal
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {goals.map((goal) => {
            const pct =
              goal.target_amount > 0
                ? Math.min(
                    100,
                    Math.round((goal.current_amount / goal.target_amount) * 100)
                  )
                : 0;
            const remaining = Math.max(0, goal.target_amount - goal.current_amount);
            const completed = remaining === 0;

            return (
              <div
                key={goal.id}
                className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                        {goal.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        Target: {goal.target_date}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(goal)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-teal-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label={`Edit ${goal.title}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(goal)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label={`Delete ${goal.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-5">
                    <div className="flex items-baseline justify-between mb-2">
                      <span className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatCurrency(goal.current_amount, cur)}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        of {formatCurrency(goal.target_amount, cur)} ({pct}%)
                      </span>
                    </div>

                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          completed
                            ? 'bg-emerald-500'
                            : 'bg-gradient-to-r from-teal-500 to-emerald-400'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex justify-between">
                      <span>Remaining</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-200">
                        {formatCurrency(remaining, cur)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Est. Completion</span>
                      <span className="font-medium text-teal-600 dark:text-teal-400">
                        {estimateCompletion(goal)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                  {completed ? (
                    <div className="flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      Goal Target Reached
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setContribGoal(goal);
                        setContribAmount('500');
                      }}
                      className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-teal-500 hover:text-slate-950 text-slate-800 dark:text-slate-200 text-xs font-semibold transition-colors"
                    >
                      + Add Money to Goal
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {editingGoal ? 'Edit Savings Goal' : 'Create Savings Goal'}
                </h3>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveGoal} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Goal Name
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. New Laptop, Goa Trip, Emergency Fund"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Target Amount ({sym})
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={targetAmount}
                      onChange={(e) => setTargetAmount(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Already Saved ({sym})
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={currentAmount}
                      onChange={(e) => setCurrentAmount(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Target Date
                  </label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    required
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : editingGoal ? 'Save Changes' : 'Create Goal'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Contribution Modal */}
      <AnimatePresence>
        {contribGoal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Add Money to {contribGoal.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setContribGoal(null)}
                  className="p-1 text-slate-400"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleContribute} className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {[250, 500, 1000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setContribAmount(String(preset))}
                      className="py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-500"
                    >
                      +{sym}
                      {preset}
                    </button>
                  ))}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Custom Amount ({sym})
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={contribAmount}
                    onChange={(e) => setContribAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold"
                >
                  Confirm Contribution
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Savings Goal"
        description={`Delete "${deleteTarget?.title}"? This action cannot be undone.`}
        onConfirm={() => {
          if (deleteTarget) void deleteSavingsGoal(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
