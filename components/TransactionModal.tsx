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
  Minus,
  Plus,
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
import { formatCurrency, toISODate } from '@/lib/finance-engine';
import {
  cleanScannedProductName,
  scanReceiptLocally,
  validateReceiptExtraction,
  type ReceiptSummaryTotals,
  type ReceiptValidationReport,
} from '@/lib/receipt-ocr';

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
  const { profile, addTransaction, addTransactionsBatch, updateTransaction } =
    usePocketPilot();
  const [type, setType] = useState<'expense' | 'income'>(
    editingTransaction ? editingTransaction.type : initialType
  );
  const [title, setTitle] = useState(editingTransaction?.title || '');
  const initialQty =
    editingTransaction && editingTransaction.type === 'expense'
      ? Math.max(1, Math.floor(editingTransaction.quantity || 1))
      : 1;
  const initialUnitPrice =
    editingTransaction && editingTransaction.type === 'expense'
      ? editingTransaction.unit_price ??
        (initialQty > 1
          ? Math.round((editingTransaction.amount / initialQty) * 100) / 100
          : editingTransaction.amount)
      : editingTransaction?.amount;
  const [amount, setAmount] = useState(
    editingTransaction ? String(initialUnitPrice ?? editingTransaction.amount) : ''
  );
  const [quantity, setQuantity] = useState(String(initialQty));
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
  const [scanningLabel, setScanningLabel] = useState('Reading receipt...');
  const [scanStatus, setScanStatus] = useState<{
    kind: 'idle' | 'success' | 'error';
    message?: string;
    confidence?: string;
  }>({ kind: 'idle' });
  const [scannedItems, setScannedItems] = useState<
    Array<{
      id: string;
      selected: boolean;
      productName: string;
      price: string;
      quantity: string;
      printedLineTotal?: number;
      uncertain?: boolean;
      uncertaintyReason?: string;
    }>
  >([]);
  const [receiptSummary, setReceiptSummary] = useState<ReceiptSummaryTotals | null>(null);
  const [scanValidation, setScanValidation] = useState<ReceiptValidationReport | null>(null);
  const [singleItemUncertainty, setSingleItemUncertainty] = useState<string | null>(null);
  const [savingBatch, setSavingBatch] = useState(false);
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
      setQuantity('1');
      setScannedItems([]);
      setReceiptSummary(null);
      setScanValidation(null);
      setSingleItemUncertainty(null);
    }
  };

  const normalizeMimeType = (file: File): 'image/jpeg' | 'image/png' | 'image/webp' | null => {
    const raw = (file.type || '').toLowerCase();
    if (raw === 'image/jpeg' || raw === 'image/jpg') return 'image/jpeg';
    if (raw === 'image/png') return 'image/png';
    if (raw === 'image/webp') return 'image/webp';
    // Allow mobile camera/gallery formats like HEIC/HEIF to be converted to JPEG via canvas
    if (raw.startsWith('image/')) return 'image/jpeg';
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
    if (name.endsWith('.png')) return 'image/png';
    if (name.endsWith('.webp')) return 'image/webp';
    if (name.endsWith('.heic') || name.endsWith('.heif') || name.endsWith('.bmp')) {
      return 'image/jpeg';
    }
    return null;
  };

  const prepareReceiptImage = async (
    file: File,
    normalizedMime: 'image/jpeg' | 'image/png' | 'image/webp'
  ): Promise<{ dataUrl: string; base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }> => {
    const renderSourceToJpeg = (
      source: CanvasImageSource,
      srcWidth: number,
      srcHeight: number
    ) => {
      const maxDim = 1800; // Crisp enough for small thermal-receipt fonts on mobile cameras
      const scale = Math.min(1, maxDim / Math.max(1, Math.max(srcWidth, srcHeight)));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(srcWidth * scale));
      canvas.height = Math.max(1, Math.round(srcHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

      // Keep crisp quality (0.86), stepping down only if payload would be very large
      let dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      if (dataUrl.length > 4_800_000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.75);
      }
      const base64 = dataUrl.split(',')[1] || '';
      return { dataUrl, base64, mimeType: 'image/jpeg' as const };
    };

    // Prefer EXIF-orientation-aware createImageBitmap so portrait/rotated phone photos stay upright
    if (typeof window !== 'undefined' && typeof window.createImageBitmap === 'function') {
      try {
        const bitmap = await window.createImageBitmap(file, {
          imageOrientation: 'from-image',
        });
        try {
          const rendered = renderSourceToJpeg(bitmap, bitmap.width, bitmap.height);
          if (rendered && rendered.base64) return rendered;
        } finally {
          bitmap.close();
        }
      } catch {
        // Fall through to FileReader + HTMLImageElement decoding
      }
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read the selected image file.'));
      reader.onload = () => {
        const originalDataUrl = String(reader.result || '');
        const fallbackBase64 = originalDataUrl.split(',')[1] || '';

        const img = new window.Image();
        img.onerror = () => {
          resolve({
            dataUrl: originalDataUrl,
            base64: fallbackBase64,
            mimeType: normalizedMime,
          });
        };
        img.onload = () => {
          try {
            const rendered = renderSourceToJpeg(img, img.width, img.height);
            if (rendered && rendered.base64) {
              resolve(rendered);
              return;
            }
          } catch {
            // Use raw fallback below
          }
          resolve({
            dataUrl: originalDataUrl,
            base64: fallbackBase64,
            mimeType: normalizedMime,
          });
        };
        img.src = originalDataUrl;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so re-uploading the same photo triggers onChange
    e.target.value = '';
    if (!file) return;

    const normalizedMime = normalizeMimeType(file);
    if (!normalizedMime) {
      setScanStatus({
        kind: 'error',
        message: 'Please select a JPG, PNG, or WebP receipt photo.',
      });
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setScanStatus({
        kind: 'error',
        message: 'Receipt image must be under 15 MB.',
      });
      return;
    }

    setScanning(true);
    setScanningLabel('Scanning individual items...');
    setScanStatus({ kind: 'idle' });
    setScannedItems([]);
    setReceiptSummary(null);
    setScanValidation(null);
    setSingleItemUncertainty(null);

    const applyExtractedItems = (
      rawItems: Array<{
        productName?: unknown;
        price?: unknown;
        quantity?: unknown;
        lineTotal?: unknown;
        uncertain?: unknown;
        uncertaintyReason?: unknown;
      }>,
      confidenceRaw?: unknown,
      sourceLabel: 'server' | 'device' = 'server',
      rawSummary?: ReceiptSummaryTotals | null
    ) => {
      const normalizedSummary: ReceiptSummaryTotals = {
        subtotal:
          rawSummary && Number(rawSummary.subtotal) > 0
            ? Math.round(Number(rawSummary.subtotal) * 100) / 100
            : null,
        discount:
          rawSummary && Number(rawSummary.discount) > 0
            ? Math.round(Number(rawSummary.discount) * 100) / 100
            : null,
        tax:
          rawSummary && Number(rawSummary.tax) > 0
            ? Math.round(Number(rawSummary.tax) * 100) / 100
            : null,
        grandTotal:
          rawSummary && Number(rawSummary.grandTotal) > 0
            ? Math.round(Number(rawSummary.grandTotal) * 100) / 100
            : null,
      };

      const preItems = rawItems
        .map((item) => {
          const productName =
            typeof item?.productName === 'string'
              ? cleanScannedProductName(item.productName)
              : '';
          const parsedPrice = Number(item?.price);
          const price =
            Number.isFinite(parsedPrice) && parsedPrice > 0
              ? Math.round(parsedPrice * 100) / 100
              : 0;
          const parsedQty = Math.floor(Number(item?.quantity));
          const quantity =
            Number.isFinite(parsedQty) && parsedQty >= 1
              ? Math.min(9999, parsedQty)
              : 1;
          const parsedLineTotal = Number(item?.lineTotal);
          const lineTotal =
            Number.isFinite(parsedLineTotal) && parsedLineTotal > 0
              ? Math.round(parsedLineTotal * 100) / 100
              : undefined;
          return {
            productName,
            price,
            quantity,
            lineTotal,
            uncertain: Boolean(item?.uncertain),
            uncertaintyReason:
              typeof item?.uncertaintyReason === 'string' && item.uncertaintyReason.trim()
                ? item.uncertaintyReason.trim()
                : undefined,
          };
        })
        .filter((item) => item.productName.length > 0 || item.price > 0 || (item.lineTotal ?? 0) > 0);

      const { items: validatedItems, validation } = validateReceiptExtraction(
        preItems,
        normalizedSummary
      );

      const parsedItems = validatedItems.map((item, idx) => ({
        id: `scan-${Date.now()}-${idx}`,
        selected: true,
        productName: item.productName,
        price: item.price > 0 ? String(item.price) : '',
        quantity: String(item.quantity),
        printedLineTotal: preItems[idx]?.lineTotal,
        uncertain: item.uncertain,
        uncertaintyReason: item.uncertaintyReason,
      }));

      setReceiptSummary(normalizedSummary);
      setScanValidation(validation);

      const confidence =
        confidenceRaw === 'high' ||
        confidenceRaw === 'medium' ||
        confidenceRaw === 'low'
          ? confidenceRaw
          : 'medium';

      if (parsedItems.length === 0) {
        setScanStatus({
          kind: 'error',
          message:
            'Could not read individual items clearly from this image. Try a brighter, closer photo or enter them manually below.',
        });
        return false;
      }

      if (parsedItems.length === 1) {
        // Single item receipt: fill the form directly
        const only = parsedItems[0];
        if (only.productName) setTitle(only.productName);
        if (only.price) setAmount(only.price);
        setQuantity(only.quantity);
        setSingleItemUncertainty(
          only.uncertain
            ? only.uncertaintyReason || 'Verify this scanned item before saving.'
            : validation.status === 'mismatch'
              ? validation.message
              : null
        );
        setScanStatus({
          kind: 'success',
          confidence,
          message:
            only.productName && only.price
              ? `Scanned 1 item${sourceLabel === 'device' ? ' on device' : ''} into the form below. Review or edit before saving.`
              : only.productName
                ? 'Found product name, but price was unclear. Enter the price manually below.'
                : 'Found price, but product name was unclear. Enter the product name manually below.',
        });
      } else {
        // Multi-item receipt: keep every product and price separate
        setScannedItems(parsedItems);
        setSingleItemUncertainty(null);
        const uncertainCount = parsedItems.filter((i) => i.uncertain).length;
        setScanStatus({
          kind: 'success',
          confidence,
          message: `Found ${parsedItems.length} separate items${sourceLabel === 'device' ? ' on device' : ''}${
            uncertainCount > 0 ? ` (${uncertainCount} flagged to verify)` : ''
          }. Review them below and save as separate expenses, or click "Use" for one.`,
        });
      }
      return true;
    };

    try {
      const prepared = await prepareReceiptImage(file, normalizedMime);
      setReceiptPreview(prepared.dataUrl);
      if (!prepared.base64) {
        setScanStatus({
          kind: 'error',
          message: 'Could not read image data. Please enter product name and price manually.',
        });
        return;
      }

      const isStaticHost =
        typeof window !== 'undefined' &&
        window.location.hostname.endsWith('.github.io');

      let serverSucceeded = false;

      if (!isStaticHost) {
        try {
          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), 30000);
          const res = await fetch('/api/ai/scan-receipt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageBase64: prepared.base64,
              mimeType: prepared.mimeType,
            }),
            signal: controller.signal,
          }).finally(() => window.clearTimeout(timer));

          const contentType = res.headers.get('content-type') || '';
          const data = contentType.includes('application/json')
            ? await res.json()
            : null;

          if (res.ok && data && Array.isArray(data.items)) {
            serverSucceeded = true;
            applyExtractedItems(
              data.items,
              data.confidence,
              'server',
              data.summary ?? null
            );
          }
        } catch {
          // Server endpoint unreachable or timed out — fall through to on-device OCR
        }
      }

      if (!serverSucceeded) {
        // Seamless automatic fallback: real browser-side OCR (works on GitHub Pages, offline, and if server route is unavailable)
        const localResult = await scanReceiptLocally(prepared.dataUrl, (label) => {
          setScanningLabel(label);
        });
        applyExtractedItems(
          localResult.items,
          localResult.confidence,
          'device',
          localResult.summary ?? null
        );
      }
    } catch {
      setScanStatus({
        kind: 'error',
        message:
          'Could not read this photo clearly. Try a sharper image or enter the product name and price manually below.',
      });
    } finally {
      setScanning(false);
    }
  };

  const handleSaveSeparateItems = async () => {
    setFormError(null);
    const chosen = scannedItems.filter((item) => item.selected);
    if (chosen.length === 0) {
      setFormError('Select at least one scanned item to save.');
      return;
    }
    for (const item of chosen) {
      const name = item.productName.trim();
      const unitPrice = Number(item.price);
      const qty = Math.floor(Number(item.quantity));
      if (name.length < 2) {
        setFormError('Every selected item needs a product name (at least 2 characters).');
        return;
      }
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        setFormError(`Enter a valid price for "${name}".`);
        return;
      }
      if (!Number.isFinite(qty) || qty < 1 || qty > 9999) {
        setFormError(`Enter a valid quantity (1+) for "${name}".`);
        return;
      }
    }
    if (!date) {
      setFormError('Please select a transaction date.');
      return;
    }

    setSavingBatch(true);
    try {
      const batchPayloads = chosen.map((item) => {
        const unitPrice = Math.round(Number(item.price) * 100) / 100;
        const qty = Math.floor(Number(item.quantity));
        const totalAmount = Math.round(unitPrice * qty * 100) / 100;
        return {
          title: item.productName.trim(),
          amount: totalAmount,
          quantity: qty,
          unit_price: unitPrice,
          type: 'expense' as const,
          category,
          payment_method: paymentMethod,
          description: description.trim(),
          transaction_date: date,
        };
      });
      await addTransactionsBatch(batchPayloads);
      onClose();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to save scanned items.'
      );
    } finally {
      setSavingBatch(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    const numericAmount = Number(amount);
    const parsedQty = type === 'expense' ? Math.floor(Number(quantity)) : 1;

    if (trimmedTitle.length < 2) {
      setFormError('Please enter a short descriptive title.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Please enter a valid price greater than 0.');
      return;
    }
    if (
      type === 'expense' &&
      (!Number.isFinite(parsedQty) || parsedQty < 1 || parsedQty > 9999)
    ) {
      setFormError('Please enter a valid quantity (1 or more).');
      return;
    }
    if (!date) {
      setFormError('Please select a transaction date.');
      return;
    }

    setSubmitting(true);
    try {
      const unitPrice = Math.round(numericAmount * 100) / 100;
      const totalAmount =
        type === 'expense'
          ? Math.round(unitPrice * parsedQty * 100) / 100
          : unitPrice;

      const payload = {
        title: trimmedTitle,
        amount: totalAmount,
        ...(type === 'expense'
          ? { quantity: parsedQty, unit_price: unitPrice }
          : {}),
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
                        Extracts clean product names only (no serial numbers or quantities mixed in), with separate price &amp; qty fields.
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
                      accept="image/*"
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
                          width={56}
                          height={56}
                          unoptimized
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {scanning
                          ? scanningLabel
                          : scannedItems.length > 0
                            ? `${scannedItems.length} items detected — kept separate below.`
                            : 'Receipt attached — review product name and price below.'}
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

                  {scanStatus.kind === 'success' && singleItemUncertainty && scannedItems.length === 0 && (
                    <div className="mt-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/35 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{singleItemUncertainty}</span>
                    </div>
                  )}

                  {scanStatus.kind === 'error' && (
                    <div className="mt-3 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{scanStatus.message}</span>
                    </div>
                  )}

                  {scannedItems.length > 0 && (() => {
                    const selectedItems = scannedItems.filter((i) => i.selected);
                    const liveSelectedSum =
                      Math.round(
                        selectedItems.reduce(
                          (sum, i) =>
                            sum +
                            (Number(i.price) || 0) *
                              Math.max(1, Math.floor(Number(i.quantity)) || 1),
                          0
                        ) * 100
                      ) / 100;
                    const expectedSubtotal = scanValidation?.expectedSubtotal ?? null;
                    const liveDiff =
                      expectedSubtotal !== null && expectedSubtotal > 0
                        ? Math.round((liveSelectedSum - expectedSubtotal) * 100) / 100
                        : null;
                    const isMatch =
                      liveDiff !== null &&
                      expectedSubtotal !== null &&
                      Math.abs(liveDiff) <= Math.max(1, expectedSubtotal * 0.015);

                    return (
                    <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          Separate Items ({selectedItems.length}/
                          {scannedItems.length} selected)
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              const allSelected = scannedItems.every((i) => i.selected);
                              setScannedItems((prev) =>
                                prev.map((i) => ({ ...i, selected: !allSelected }))
                              );
                            }}
                            className="font-medium text-teal-600 dark:text-teal-400 hover:underline"
                          >
                            {scannedItems.every((i) => i.selected)
                              ? 'Unselect all'
                              : 'Select all'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setScannedItems([]);
                              setReceiptSummary(null);
                              setScanValidation(null);
                            }}
                            className="font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
                          >
                            Clear
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                        {scannedItems.map((item) => {
                          const rowPrice = Number(item.price) || 0;
                          const rowQty = Math.max(1, Math.floor(Number(item.quantity)) || 1);
                          const rowTotal = Math.round(rowPrice * rowQty * 100) / 100;
                          const hasPrintedMismatch =
                            typeof item.printedLineTotal === 'number' &&
                            item.printedLineTotal > 0 &&
                            rowPrice > 0 &&
                            Math.abs(rowTotal - item.printedLineTotal) >
                              Math.max(0.5, item.printedLineTotal * 0.02);

                          return (
                          <div
                            key={item.id}
                            className={`p-2 rounded-lg border space-y-1.5 transition-colors ${
                              !item.selected
                                ? 'bg-slate-100/60 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800 opacity-60'
                                : item.uncertain || hasPrintedMismatch
                                  ? 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-400/70 dark:border-amber-500/50'
                                  : 'bg-white dark:bg-slate-950/70 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={item.selected}
                                onChange={(e) =>
                                  setScannedItems((prev) =>
                                    prev.map((row) =>
                                      row.id === item.id
                                        ? { ...row, selected: e.target.checked }
                                        : row
                                    )
                                  )
                                }
                                aria-label={`Select ${item.productName || 'item'}`}
                                className="h-4 w-4 rounded text-teal-500 focus:ring-teal-500 shrink-0"
                              />
                              <input
                                type="text"
                                value={item.productName}
                                onChange={(e) =>
                                  setScannedItems((prev) =>
                                    prev.map((row) =>
                                      row.id === item.id
                                        ? {
                                            ...row,
                                            productName: e.target.value,
                                            uncertain: false,
                                            uncertaintyReason: undefined,
                                          }
                                        : row
                                    )
                                  )
                                }
                                placeholder="Product name"
                                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setTitle(item.productName);
                                  setAmount(item.price);
                                  setQuantity(item.quantity || '1');
                                }}
                                className="px-2 py-1 text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:bg-teal-500/10 rounded-md whitespace-nowrap shrink-0"
                              >
                                Use
                              </button>
                            </div>
                            <div className="grid grid-cols-3 gap-2 pl-6 items-center">
                              <label className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                <span className="shrink-0">Unit ({sym})</span>
                                <input
                                  type="number"
                                  min="0.01"
                                  step="any"
                                  value={item.price}
                                  onChange={(e) =>
                                    setScannedItems((prev) =>
                                      prev.map((row) =>
                                        row.id === item.id
                                          ? {
                                              ...row,
                                              price: e.target.value,
                                              uncertain: false,
                                              uncertaintyReason: undefined,
                                            }
                                          : row
                                      )
                                    )
                                  }
                                  placeholder="0"
                                  aria-label={`Unit price for ${item.productName || 'item'}`}
                                  className="w-full min-w-0 px-1.5 py-1 text-xs font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                                />
                              </label>
                              <label className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                <span className="shrink-0">Qty</span>
                                <input
                                  type="number"
                                  min="1"
                                  max="9999"
                                  step="1"
                                  value={item.quantity}
                                  onChange={(e) =>
                                    setScannedItems((prev) =>
                                      prev.map((row) =>
                                        row.id === item.id
                                          ? {
                                              ...row,
                                              quantity: e.target.value,
                                              uncertain: false,
                                              uncertaintyReason: undefined,
                                            }
                                          : row
                                      )
                                    )
                                  }
                                  aria-label={`Quantity for ${item.productName || 'item'}`}
                                  className="w-full min-w-0 px-1.5 py-1 text-xs text-center font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                                />
                              </label>
                              <div className="text-right text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-200 truncate">
                                <span className="text-slate-400 dark:text-slate-500 mr-1">Total</span>
                                <strong>{formatCurrency(rowTotal, profile?.currency || 'INR')}</strong>
                              </div>
                            </div>
                            {(item.uncertain || hasPrintedMismatch) && (
                              <div className="pl-6 flex items-start gap-1 text-[10px] text-amber-700 dark:text-amber-300">
                                <AlertCircle className="h-3 w-3 shrink-0 mt-0.5" />
                                <span>
                                  {item.uncertaintyReason ||
                                    `Check math: ${rowQty} × ${rowPrice} = ${rowTotal}, printed ${item.printedLineTotal}`}
                                  {item.printedLineTotal && hasPrintedMismatch && item.uncertaintyReason
                                    ? ` (Printed: ${formatCurrency(item.printedLineTotal, profile?.currency || 'INR')})`
                                    : ''}
                                </span>
                              </div>
                            )}
                          </div>
                          );
                        })}
                      </div>

                      {expectedSubtotal !== null && expectedSubtotal > 0 && (
                        <div
                          className={`p-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                            isMatch
                              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/10 border-amber-500/35 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 font-medium">
                            {isMatch ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            )}
                            {isMatch
                              ? `Matches receipt subtotal (${formatCurrency(expectedSubtotal, profile?.currency || 'INR')})`
                              : `Subtotal mismatch: items sum ${formatCurrency(liveSelectedSum, profile?.currency || 'INR')} vs receipt ${formatCurrency(expectedSubtotal, profile?.currency || 'INR')} (${liveDiff && liveDiff > 0 ? '+' : ''}${formatCurrency(liveDiff || 0, profile?.currency || 'INR')})`}
                          </span>
                          {(receiptSummary?.discount || receiptSummary?.tax || receiptSummary?.grandTotal) && (
                            <span className="font-mono tabular-nums opacity-80">
                              {receiptSummary?.discount
                                ? `Disc: -${formatCurrency(receiptSummary.discount, profile?.currency || 'INR')} `
                                : ''}
                              {receiptSummary?.tax
                                ? `Tax: ${formatCurrency(receiptSummary.tax, profile?.currency || 'INR')} `
                                : ''}
                              {receiptSummary?.grandTotal
                                ? `Bill: ${formatCurrency(receiptSummary.grandTotal, profile?.currency || 'INR')}`
                                : ''}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          Selected total:{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {formatCurrency(liveSelectedSum, profile?.currency || 'INR')}
                          </strong>
                        </span>
                        <button
                          type="button"
                          disabled={savingBatch || selectedItems.length === 0}
                          onClick={() => void handleSaveSeparateItems()}
                          className="px-3.5 py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
                        >
                          {savingBatch
                            ? 'Saving...'
                            : `Save ${selectedItems.length} Separate Expenses`}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Each item is saved as its own expense using the Date, Category, Payment Method, and Notes below.
                      </p>
                    </div>
                    );
                  })()}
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

                <div
                  className={
                    type === 'expense'
                      ? 'grid grid-cols-2 sm:grid-cols-12 gap-3'
                      : 'grid grid-cols-2 gap-3'
                  }
                >
                  <div className={type === 'expense' ? 'sm:col-span-4' : ''}>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Price ({sym})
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

                  {type === 'expense' && (
                    <div className="sm:col-span-3">
                      <label
                        htmlFor="expense-quantity-input"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        Quantity
                      </label>
                      <div className="flex items-center rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden focus-within:ring-2 focus-within:ring-teal-500/50">
                        <button
                          type="button"
                          onClick={() =>
                            setQuantity((prev) =>
                              String(Math.max(1, (Math.floor(Number(prev)) || 1) - 1))
                            )
                          }
                          aria-label="Decrease quantity"
                          className="h-10 w-8 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          id="expense-quantity-input"
                          type="number"
                          min="1"
                          max="9999"
                          step="1"
                          value={quantity}
                          onChange={(e) => setQuantity(e.target.value)}
                          onBlur={() =>
                            setQuantity((prev) =>
                              String(Math.max(1, Math.min(9999, Math.floor(Number(prev)) || 1)))
                            )
                          }
                          className="w-full min-w-0 py-2.5 text-center text-sm font-mono tabular-nums bg-transparent text-slate-900 dark:text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          required
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setQuantity((prev) =>
                              String(Math.min(9999, (Math.floor(Number(prev)) || 1) + 1))
                            )
                          }
                          aria-label="Increase quantity"
                          className="h-10 w-8 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className={type === 'expense' ? 'col-span-2 sm:col-span-5' : ''}>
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

                {type === 'expense' &&
                  (Math.floor(Number(quantity)) || 1) > 1 &&
                  Number(amount) > 0 && (
                    <div className="-mt-2 px-3 py-2 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                        {Math.floor(Number(quantity))} ×{' '}
                        {formatCurrency(Number(amount), profile?.currency || 'INR')}
                      </span>
                      <span className="font-semibold text-teal-700 dark:text-teal-300 font-mono tabular-nums">
                        Total:{' '}
                        {formatCurrency(
                          Math.round(
                            Number(amount) * Math.floor(Number(quantity)) * 100
                          ) / 100,
                          profile?.currency || 'INR'
                        )}
                      </span>
                    </div>
                  )}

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
