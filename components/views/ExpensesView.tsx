'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  ScanLine,
  Pencil,
  Trash2,
  Eye,
  X,
  ArrowUpDown,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePocketPilot } from '../PocketPilotProvider';
import { CategoryIcon } from '../CategoryIcon';
import { ConfirmDialog } from '../ConfirmDialog';
import { formatCurrency, toISODate } from '@/lib/finance-engine';
import { EXPENSE_CATEGORIES, type Transaction } from '@/lib/types';

interface ExpensesViewProps {
  onAddExpense: (withScanner?: boolean) => void;
  onEditTransaction: (tx: Transaction) => void;
}

export function ExpensesView({
  onAddExpense,
  onEditTransaction,
}: ExpensesViewProps) {
  const { profile, transactions, deleteTransaction } = usePocketPilot();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<
    'all' | 'week' | 'month' | 'lastMonth' | 'custom'
  >('all');
  const [customDate, setCustomDate] = useState('');
  const [sortBy, setSortBy] = useState<
    'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'
  >('date-desc');

  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);

  const cur = profile?.currency || 'INR';

  const expenses = useMemo(
    () => transactions.filter((t) => t.type === 'expense'),
    [transactions]
  );

  const filtered = useMemo(() => {
    const now = new Date();
    const curMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prevD = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthPrefix = `${prevD.getFullYear()}-${String(prevD.getMonth() + 1).padStart(2, '0')}`;
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 6);
    const weekAgoIso = toISODate(weekAgo);

    return expenses
      .filter((tx) => {
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          const matchTitle = tx.title.toLowerCase().includes(q);
          const matchNotes = (tx.description || '').toLowerCase().includes(q);
          const matchCat = tx.category.toLowerCase().includes(q);
          if (!matchTitle && !matchNotes && !matchCat) return false;
        }
        if (categoryFilter !== 'ALL' && tx.category !== categoryFilter) {
          return false;
        }
        if (dateFilter === 'week' && tx.transaction_date < weekAgoIso) {
          return false;
        }
        if (
          dateFilter === 'month' &&
          !tx.transaction_date.startsWith(curMonthPrefix)
        ) {
          return false;
        }
        if (
          dateFilter === 'lastMonth' &&
          !tx.transaction_date.startsWith(prevMonthPrefix)
        ) {
          return false;
        }
        if (dateFilter === 'custom' && customDate && tx.transaction_date !== customDate) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'date-desc')
          return b.transaction_date.localeCompare(a.transaction_date);
        if (sortBy === 'date-asc')
          return a.transaction_date.localeCompare(b.transaction_date);
        if (sortBy === 'amount-desc') return b.amount - a.amount;
        return a.amount - b.amount;
      });
  }, [expenses, search, categoryFilter, dateFilter, customDate, sortBy]);

  const filteredTotal = useMemo(
    () => filtered.reduce((s, t) => s + t.amount, 0),
    [filtered]
  );

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteTransaction(deleteTarget.id);
      if (detailTx?.id === deleteTarget.id) setDetailTx(null);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Showing {filtered.length} expense{filtered.length === 1 ? '' : 's'}
              {' · '}Total{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                {formatCurrency(filteredTotal, cur)}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAddExpense(true)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ScanLine className="h-3.5 w-3.5 text-teal-500" />
              Scan Receipt
            </button>
            <button
              type="button"
              onClick={() => onAddExpense(false)}
              className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add Expense
            </button>
          </div>
        </div>

        {/* Search, Category, Date, Sort Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search expenses by title or note..."
              className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="w-full px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
            >
              <option value="ALL">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={dateFilter}
              onChange={(e) =>
                setDateFilter(
                  e.target.value as 'all' | 'week' | 'month' | 'lastMonth' | 'custom'
                )
              }
              aria-label="Filter by date range"
              className="w-full px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
            >
              <option value="all">All Dates</option>
              <option value="week">Last 7 Days</option>
              <option value="month">This Month</option>
              <option value="lastMonth">Last Month</option>
              <option value="custom">Exact Date</option>
            </select>
          </div>

          <div className="lg:col-span-3 flex items-center gap-2">
            {dateFilter === 'custom' && (
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="flex-1 px-2.5 py-2.5 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            )}
            <div className="relative flex-1">
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(
                    e.target.value as
                      | 'date-desc'
                      | 'date-asc'
                      | 'amount-desc'
                      | 'amount-asc'
                  )
                }
                aria-label="Sort expenses"
                className="w-full pl-8 pr-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
              >
                <option value="date-desc">Newest First</option>
                <option value="date-asc">Oldest First</option>
                <option value="amount-desc">Highest Amount</option>
                <option value="amount-asc">Lowest Amount</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Expense Ledger Table */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 px-4 text-center">
            <p className="text-base font-semibold text-slate-900 dark:text-white">
              {expenses.length === 0
                ? 'No expenses recorded yet'
                : 'No matching expenses found'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              {expenses.length === 0
                ? 'Add your first canteen meal, metro ticket, or hostel bill to start tracking.'
                : 'Try adjusting your search query, category, or date filter.'}
            </p>
            {expenses.length === 0 && (
              <button
                type="button"
                onClick={() => onAddExpense(false)}
                className="mt-4 px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Record First Expense
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/40">
                  <th className="py-3 px-4">Expense</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Date</th>
                  <th className="py-3 px-4 hidden md:table-cell">Payment</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filtered.map((tx) => (
                  <tr
                    key={tx.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryIcon category={tx.category} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate max-w-[180px] sm:max-w-[240px]">
                              {tx.title}
                            </p>
                            {(tx.quantity ?? 1) > 1 && (
                              <span className="text-[11px] font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-300 bg-teal-500/12 px-1.5 py-0.5 rounded-md shrink-0">
                                ×{tx.quantity}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {tx.category}
                            <span className="sm:hidden">
                              {' · '}
                              {tx.transaction_date}
                            </span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
                      {tx.transaction_date}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 hidden md:table-cell whitespace-nowrap">
                      {tx.payment_method}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <p className="text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        -{formatCurrency(tx.amount, cur)}
                      </p>
                      {(tx.quantity ?? 1) > 1 && (
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {tx.quantity} ×{' '}
                          {formatCurrency(
                            tx.unit_price ?? tx.amount / (tx.quantity || 1),
                            cur
                          )}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailTx(tx)}
                          className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          aria-label={`View ${tx.title}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditTransaction(tx)}
                          className="p-2 rounded-lg text-slate-400 hover:text-teal-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          aria-label={`Edit ${tx.title}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(tx)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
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

      {/* Expense Details Modal */}
      <AnimatePresence>
        {detailTx && (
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
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <CategoryIcon category={detailTx.category} size="lg" />
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {detailTx.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {detailTx.category}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailTx(null)}
                  className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  aria-label="Close details"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="py-4 space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">
                    {(detailTx.quantity ?? 1) > 1 ? 'Total Amount' : 'Amount'}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {formatCurrency(detailTx.amount, cur)}
                  </span>
                </div>
                {(detailTx.quantity ?? 1) > 1 && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">
                        Quantity
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                        {detailTx.quantity}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">
                        Price per item
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                        {formatCurrency(
                          detailTx.unit_price ??
                            detailTx.amount / (detailTx.quantity || 1),
                          cur
                        )}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Date</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                    {detailTx.transaction_date}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Payment Method</span>
                  <span className="text-slate-900 dark:text-slate-200">
                    {detailTx.payment_method}
                  </span>
                </div>
                {detailTx.description && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                      Notes
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {detailTx.description}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailTx;
                    setDetailTx(null);
                    onEditTransaction(target);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(detailTx)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Expense"
        description={`Are you sure you want to permanently remove "${deleteTarget?.title}" (${formatCurrency(deleteTarget?.amount || 0, cur)})? Dashboard totals will recalculate immediately.`}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}
