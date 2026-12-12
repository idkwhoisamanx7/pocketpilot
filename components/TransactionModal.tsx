'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import {
  X,
  Upload,
  ScanLine,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePocketPilot } from './PocketPilotProvider';
import {
  CURRENCY_CONFIG,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  type ExpenseCategory,
  type IncomeCategory,
  type PaymentMethod,
  type Transaction,
} from '@/lib/types';
import { toISODate } from '@/lib/finance-engine';

interface TransactionModalProps {
  open: boolean;
  initialType?: 'expense' | 'income';
  editingTransaction?: Transaction | null;
  openReceiptScanner?: boolean;
  onClose: () => void;
}

export function TransactionModal({
  open,
  initialType = 'expense',
  editingTransaction = null,
  openReceiptScanner = false,
  onClose,
}: TransactionModalProps) {
  const modalKey = editingTransaction
    ? `edit-${editingTransaction.id}`
    : `new-${initialType}-${openReceiptScanner ? 'scan' : 'manual'}`;

  return (
    <AnimatePresence>
      {open && (
        <TransactionModalContent
          key={modalKey}
          initialType={initialType}
          editingTransaction={editingTransaction}
          openReceiptScanner={openReceiptScanner}
          onClose={onClose}
        />
      )}
    </AnimatePresence>
  );
}

function TransactionModalContent({
  initialType,
  editingTransaction,
  openReceiptScanner,
  onClose,
}: {
  initialType: 'expense' | 'income';
  editingTransaction: Transaction | null;
  openReceiptScanner: boolean;
  onClose: () => void;
}) {
  const { profile, addTransaction, updateTransaction } = usePocketPilot();
  const [type, setType] = useState<'expense' | 'income'>(
    editingTransaction ? editingTransaction.type : initialType
  );
  const [title, setTitle] = useState(editingTransaction?.title || '');
  const [amount, setAmount] = useState(
    editingTransaction ? String(editingTransaction.amount) : ''
  );
  const [category, setCategory] = useState<ExpenseCategory | IncomeCategory>(
    editingTransaction
      ? editingTransaction.category
      : initialType === 'expense'
        ? 'Food and Drinks'
        : 'Monthly Pocket Money'
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    editingTransaction ? editingTransaction.payment_method : 'UPI'
  );
  const [date, setDate] = useState(
    editingTransaction ? editingTransaction.transaction_date : toISODate(new Date())
  );
  const [description, setDescription] = useState(
    editingTransaction?.description || ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Receipt scanning state
  const [showScanner, setShowScanner] = useState(
    !editingTransaction && openReceiptScanner && initialType === 'expense'
  );
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState<{
    kind: 'idle' | 'success' | 'error';
    message?: string;
    confidence?: string;
  }>({ kind: 'idle' });
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sym = CURRENCY_CONFIG[profile?.currency || 'INR'].symbol;

  const handleTypeSwitch = (nextType: 'expense' | 'income') => {
    setType(nextType);
    setCategory(
      nextType === 'expense' ? 'Food and Drinks' : 'Monthly Pocket Money'
    );
    if (nextType === 'income') {
      setShowScanner(false);
    }
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setScanStatus({
        kind: 'error',
        message: 'Please select a JPEG, PNG, or WebP receipt photo.',
      });
      return;
    }
    if (file.size > 5.5 * 1024 * 1024) {
      setScanStatus({
        kind: 'error',
        message: 'Receipt image must be under 5.5 MB.',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setReceiptPreview(dataUrl);
      const base64 = dataUrl.split(',')[1];
      if (!base64) return;

      setScanning(true);
      setScanStatus({ kind: 'idle' });
      try {
        const res = await fetch('/api/ai/scan-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: base64, mimeType: file.type }),
        });
        const data = await res.json();

        if (!res.ok) {
          setScanStatus({
            kind: 'error',
            message:
              data.error ||
              'Automatic extraction unavailable — enter receipt fields manually below.',
          });
          return;
        }

        if (data.merchant) setTitle(data.merchant);
        if (data.amount && data.amount > 0) setAmount(String(data.amount));
        if (data.date) setDate(data.date);
        if (data.category) setCategory(data.category as ExpenseCategory);
        if (data.notes) setDescription(data.notes);

        setScanStatus({
          kind: 'success',
          confidence: data.confidence || 'medium',
          message:
            data.amount > 0
              ? 'Receipt extracted. Please review every field below before saving.'
              : 'Receipt scanned, but total amount was unclear. Confirm details manually.',
        });
      } catch {
        setScanStatus({
          kind: 'error',
          message:
            'Could not reach receipt scanner. Please confirm the details manually below.',
        });
      } finally {
        setScanning(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    const numericAmount = Number(amount);

    if (trimmedTitle.length < 2) {
      setFormError('Please enter a short descriptive title.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Please enter a valid amount greater than 0.');
      return;
    }
    if (!date) {
      setFormError('Please select a transaction date.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: trimmedTitle,
        amount: Math.round(numericAmount * 100) / 100,
        type,
        category,
        payment_method: paymentMethod,
        description: description.trim(),
        transaction_date: date,
      };

      if (editingTransaction) {
        await updateTransaction(editingTransaction.id, payload);
      } else {
        await addTransaction(payload);
      }
      onClose();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to save transaction.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={
            editingTransaction
              ? 'Edit transaction'
              : type === 'expense'
                ? 'Add expense'
                : 'Add income'
          }
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.16 }}
            className="w-full max-w-lg my-auto rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {editingTransaction
                    ? `Edit ${type === 'expense' ? 'Expense' : 'Income'}`
                    : type === 'expense'
                      ? 'Record New Expense'
                      : 'Record Pocket Money / Income'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Dashboard totals, budgets, and charts update immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 max-h-[82vh] overflow-y-auto">
              {/* Type toggle when adding */}
              {!editingTransaction && (
                <div className="flex items-center justify-between gap-3 mb-5">
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 flex-1">
                    <button
                      type="button"
                      onClick={() => handleTypeSwitch('expense')}
                      className={`py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        type === 'expense'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Expense
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTypeSwitch('income')}
                      className={`py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        type === 'income'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Income / Pocket Money
                    </button>
                  </div>

                  {type === 'expense' && (
                    <button
                      type="button"
                      onClick={() => setShowScanner((s) => !s)}
                      className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                        showScanner
                          ? 'bg-teal-500/15 border-teal-500 text-teal-600 dark:text-teal-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <ScanLine className="h-3.5 w-3.5" />
                      Scan Receipt
                    </button>
                  )}
                </div>
              )}

              {/* Optional Receipt Scanner Panel */}
              {showScanner && type === 'expense' && (
                <div className="mb-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-dashed border-slate-300 dark:border-slate-700">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Upload Receipt Photo
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Extracts merchant, total, date, and suggested category for your review.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={scanning}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-500 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      {scanning ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Reading...
                        </>
                      ) : (
                        <>
                          <Upload className="h-3.5 w-3.5" />
                          Choose Image
                        </>
                      )}
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleReceiptUpload}
                      className="hidden"
                    />
                  </div>

                  {receiptPreview && (
                    <div className="mt-3 flex items-center gap-3">
                      <div className="relative h-14 w-14 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0">
                        <Image
                          src={receiptPreview}
                          alt="Uploaded receipt preview"
                          fill
                          referrerPolicy="no-referrer"
                          className="object-cover"
                        />
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {scanning
                          ? 'Analyzing receipt image with OCR...'
                          : 'Receipt attached for review.'}
                      </div>
                    </div>
                  )}

                  {scanStatus.kind === 'success' && (
                    <div className="mt-3 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-2 text-xs text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        {scanStatus.message}{' '}
                        {scanStatus.confidence && (
                          <span className="opacity-80">
                            (Confidence: {scanStatus.confidence})
                          </span>
                        )}
                      </span>
                    </div>
                  )}

                  {scanStatus.kind === 'error' && (
                    <div className="mt-3 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{scanStatus.message}</span>
                    </div>
                  )}
                </div>
              )}

              {formError && (
                <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center gap-2 text-xs text-rose-600 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {type === 'expense' ? 'Expense Title' : 'Income Source Title'}
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      type === 'expense'
                        ? 'e.g. Campus Canteen Lunch, Metro Pass'
                        : 'e.g. Monthly Allowance, Hackathon Prize'
                    }
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Amount ({sym})
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0"
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Date
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) =>
                        setCategory(
                          e.target.value as ExpenseCategory | IncomeCategory
                        )
                      }
                      className="w-full px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                    >
                      {type === 'expense'
                        ? EXPENSE_CATEGORIES.map((c) => (
                            <option key={c.name} value={c.name}>
                              {c.name}
                            </option>
                          ))
                        : INCOME_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Payment Method
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) =>
                        setPaymentMethod(e.target.value as PaymentMethod)
                      }
                      className="w-full px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                    >
                      {PAYMENT_METHODS.map((pm) => (
                        <option key={pm} value={pm}>
                          {pm}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Add context like split with friends, semester book, or UPI reference..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 transition-colors disabled:opacity-60"
                  >
                    {submitting
                      ? 'Saving...'
                      : editingTransaction
                        ? 'Save Changes'
                        : type === 'expense'
                          ? 'Save Expense'
                          : 'Save Income'}
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </div>
  );
}
