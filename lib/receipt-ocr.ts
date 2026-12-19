export interface ScannedReceiptItem {
  productName: string;
  price: number; // Unit price for 1 purchased unit
  quantity: number; // Purchased integer quantity (>= 1)
  lineTotal?: number; // Printed line total on the receipt, if visible
  uncertain?: boolean; // True when name/price/qty is ambiguous or math disagrees
  uncertaintyReason?: string;
}

export interface ReceiptSummaryTotals {
  subtotal: number | null;
  discount: number | null;
  tax: number | null;
  grandTotal: number | null;
}

export interface ReceiptValidationReport {
  itemsSum: number;
  expectedSubtotal: number | null;
  diff: number | null;
  status: 'match' | 'mismatch' | 'unknown';
  message: string;
}

export interface ReceiptOcrResult {
  items: ScannedReceiptItem[];
  confidence: 'high' | 'medium' | 'low';
  summary: ReceiptSummaryTotals;
  validation: ReceiptValidationReport;
}

const SKIP_LINE_PATTERNS: RegExp[] = [
  /\b(sub\s*-?\s*total|grand\s*-?\s*total|net\s*-?\s*total|gross\s*-?\s*total|amount\s+due|total\s+payable|net\s+payable|net\s+amt|gross\s+amt|total\s+amount|bill\s+total|bill\s+amount|total\s+bill|amount\s+payable|to\s+pay|total)\b/i,
  /\b(cgst|sgst|igst|utgst|gst|vat|tax|cess|service\s+charge|surcharge|convenience\s+fee|delivery\s+charge|packing\s+charge|container\s+charge|handling\s+fee)\b/i,
  /\b(discount|disc\.?|savings?|saved|you\s+saved|round\s*-?\s*off|rounding|promo|coupon|offer|cashback|less\s*:|rebate)\b/i,
  /\b(cash|change|tendered|paid|payment|balance|due|refund|card|visa|mastercard|rupay|maestro|amex|upi|gpay|phonepe|paytm|neft|imps|rtgs|wallet|auth\s*code|txn|rrn|cheque)\b/i,
  /\b(thank\s*you|thanks|welcome|visit\s+again|have\s+a\s+nice|powered\s+by|software|computer\s+generated|subject\s+to|e\.?\s*&\s*o\.?\s*e|goods\s+once\s+sold|no\s+exchange|terms\s+&?\s*conditions)\b/i,
  /\b(date|time|bill\s*no|inv(oice)?\s*no|receipt\s*no|order\s*(no|id)|token\s*no|ref\s*no|cashier|table|server|customer|cust\.?|guest|waiter|counter|terminal|pos\s*id|op\s*:|reg\s*:|address|phone|ph\s*:|tel\s*:|mob(ile)?|fax|email|e-?mail|gstin|gst\s*no|fssai|pan\s*no|cin\s*no|tin\s*no|dl\s*no|pin\s*code|www\.|https?:)\b/i,
  /\b(item|particulars?|description|product|name)\b.*\b(qty|quantity|rate|price|amount|amt|mrp)\b/i,
  /\b(s\.?\s*no|sr\.?\s*no|sl\.?\s*no)\b.*\b(item|particular|desc|name|qty|rate|amt)\b/i,
  /\b(no\.?\s*of\s*items?|total\s*qty|total\s*items?|total\s*pcs|items?\s*sold|pcs\s*total|qty\s*total|total\s+units?)\b/i,
  /^(batch|exp(iry)?|mfg|hsn|sac|barcode|mrp\s*:|rate\s*:|qty\s*:|items?\s*:|save\s*:|you\s+save)/i,
  /^[-=_*.~]{4,}$/,
];

// Count-unit regex (distinct from weight/volume units like 500g, 1kg, 2L, 250ml which belong to product description)
const COUNT_UNITS_RE = '(?:pcs?|pieces?|nos?|numbers?|pkts?|packets?|btls?|bottles?|units?|ea|each|pairs?|sets?|boxes?|cans?)';

// Words where a trailing small digit legitimately belongs to the product name
const NAME_NUMBER_PREFIX_RE =
  /\b(no|number|type|size|pack|star|day|tier|class|grade|pro|max|gen|part|vol|ver|version|sec|ch|plus|ultra|mini|mega|layer|ply|in|step|level|stage|mode|series|line|mark|mk|v)$/i;

/**
 * Normalizes a printed price string (supports Indian ₹, Rs., INR, lakhs/thousands commas,
 * and common thermal OCR digit confusions like O->0 or decimal comma 45,50->45.50).
 */
export function parseReceiptPrice(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 && raw < 1_000_000
      ? Math.round(raw * 100) / 100
      : 0;
  }
  if (typeof raw !== 'string') return 0;

  let cleaned = raw
    .replace(/[₹$€£]/g, '')
    .replace(/\b(?:rs|re|inr|usd|eur|gbp)\b\.?/gi, '')
    .replace(/\/-\s*$/, '')
    .replace(/[Oo]/g, '0')
    .replace(/[^0-9.,]/g, '')
    .replace(/^[.,]+/, '');

  if (!cleaned) return 0;

  // Handle single comma acting as decimal separator (e.g. "45,50")
  if (/^\d+,\d{2}$/.test(cleaned)) {
    cleaned = cleaned.replace(',', '.');
  } else {
    // Strip Indian/Western thousands commas (e.g. "1,250.00" or "1,00,000.00")
    cleaned = cleaned.replace(/,/g, '');
  }

  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0 || n >= 1_000_000) return 0;
  return Math.round(n * 100) / 100;
}

/**
 * Light, faithful cleanup for AI-extracted product names:
 * strips serial numbers, barcodes/HSN/SKU codes, and purchase-count tags
 * WITHOUT inventing, altering spelling, re-casing, or removing printed pack sizes (500g, 1kg, 2L).
 */
export function cleanScannedProductName(raw: string): string {
  let name = String(raw || '')
    .replace(/\t+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!name) return '';

  // Remove currency symbols and trailing price markers
  name = name
    .replace(/[₹$€£]/g, '')
    .replace(/\b(?:rs|re|inr|usd|eur|gbp)\b\.?/gi, '')
    .replace(/\/-\s*$/, '')
    .trim();

  // Strip leading serial numbers, bullets, SKU/HSN/barcodes, and count-qty prefixes
  for (let pass = 0; pass < 4; pass++) {
    const prev = name;
    name = name
      .replace(/^[*\-•·~_|]+/, '')
      .trim()
      // Explicit serial labels: "S.No 1", "Sr. No. 02:", "Sl 3", "Item 4 -", "SKU: 123"
      .replace(/^(?:s(?:r|l)?\.?\s*no\.?|item(?:\s*no\.?)?|no\.?|code|sku|hsn|sac)\s*[:.#\-]?\s*[A-Z0-9]{1,14}\s*[.):\-–—]?\s+/i, '')
      // Punctuated serial numbers: "1.", "01)", "(2)", "[3]", "#4", "1 -"
      .replace(/^(?:#\s*\d{1,4}|\(\d{1,4}\)|\[\d{1,4}\]|\d{1,4}\s*[.):\-–—])\s*/i, '')
      // Leading serial number followed by a barcode/SKU (e.g. "3 8901234567890 Amul Milk")
      .replace(/^\d{1,3}\s+(?=\d{4,16}\s+[A-Za-z])/i, '')
      // Leading long barcode / numeric item code (4+ digits before a product name)
      .replace(/^\d{4,16}\s+(?=[A-Za-z])/i, '')
      // Bare leading 1-3 digit serial number followed by a word (preserve "5 Star", "7Up", "2L", "500g", "1kg")
      .replace(
        /^\d{1,3}\s+(?=(?!star\b|up\b|days?\b|in\b|hrs?\b|hours?\b|mins?\b|way\b|d\b|g\b|kg\b|gm\b|gms\b|ml\b|l\b|ltr\b|pack\b|pcs?\b|nos?\b)[A-Za-z]{2,})/i,
        ''
      )
      // Leading count-quantity prefixes: "Qty 2 ", "2x ", "2 x ", "x2 ", "2 pcs "
      .replace(
        new RegExp(`^(?:qty|quantity|qnty|q)\\s*[:.\\-=]?\\s*\\d{1,4}\\s*(?:${COUNT_UNITS_RE}|x|×)?\\s*[.):\\-–—]?\\s*`, 'i'),
        ''
      )
      .replace(/^\d{1,3}\s*[xX×*]\s+(?=[A-Za-z])/i, '')
      .replace(/^[xX×*]\s*\d{1,3}\s+(?=[A-Za-z])/i, '')
      .replace(
        new RegExp(`^\\d{1,3}\\s+${COUNT_UNITS_RE}\\b\\s*[:.\\-–—]?\\s*`, 'i'),
        ''
      )
      .trim();

    if (name === prev) break;
  }

  // Strip trailing HSN/tax tags and count-quantity markers (while KEEPING 500g, 1kg, 2L, 250ml!)
  for (let pass = 0; pass < 4; pass++) {
    const prev = name;
    name = name
      .replace(/\s*\b(?:hsn|sac|sku|gst|cgst|sgst|igst|vat|tax)\b\s*[:.\-]?\s*\d*(?:\.\d+)?%?\s*$/i, '')
      .replace(/\s*\(\s*(?:h|t|gst|tax|\d+%?)\s*\)\s*$/i, '')
      .replace(/\s+\d+(?:\.\d+)?%\s*$/i, '')
      .replace(
        new RegExp(`\\s*\\(\\s*(?:qty|q)?\\s*[:.\\-=]?\\s*[xX×*]?\\s*\\d{1,3}\\s*${COUNT_UNITS_RE}?\\s*\\)\\s*$`, 'i'),
        ''
      )
      .replace(
        new RegExp(`\\s*\\[\\s*(?:qty|q)?\\s*[:.\\-=]?\\s*[xX×*]?\\s*\\d{1,3}\\s*${COUNT_UNITS_RE}?\\s*\\]\\s*$`, 'i'),
        ''
      )
      .replace(
        new RegExp(`\\s+\\b(?:qty|quantity|qnty)\\b\\s*[:.\\-=]?\\s*\\d{1,4}\\s*${COUNT_UNITS_RE}?\\s*$`, 'i'),
        ''
      )
      .replace(/\s+[xX×*]\s*\d{1,3}(?:\s*=\s*\d+(?:\.\d{1,2})?)?\s*$/i, '')
      .replace(/\s+\d{1,3}\s*[xX×*]\s*$/i, '')
      .replace(
        new RegExp(`\\s+\\d{1,3}\\s*${COUNT_UNITS_RE}\\b\\.?\\s*$`, 'i'),
        ''
      )
      .replace(/\s+\b(?:qty|quantity|qnty|nos?|pcs?)\b\.?\s*$/i, '')
      .replace(/[\s:\-–—.,;|/\\#*=+]+$/, '')
      .trim();

    if (name === prev) break;
  }

  // Strip a stray trailing bare count digit (e.g. "Cold Coffee 2" -> "Cold Coffee"),
  // never stripping digits attached to units like "500g", "1kg", "2L", "250ml"
  const trailingNumMatch = name.match(/^(.+\s+)?([A-Za-z][A-Za-z&'’\-]{1,})\s+(\d{1,2})$/);
  if (trailingNumMatch) {
    const prevWord = trailingNumMatch[2];
    if (!NAME_NUMBER_PREFIX_RE.test(prevWord)) {
      name = `${trailingNumMatch[1] || ''}${prevWord}`.trim();
    }
  }

  return name
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s:\-–—.,;|/\\#]+|[\s:\-–—.,;|/\\#]+$/g, '')
    .trim()
    .slice(0, 100);
}

/**
 * Computes math validation between extracted items and printed receipt subtotal/grand total.
 * Also flags individual items whose qty × unitPrice disagrees with their printed lineTotal
 * or whose name/price is missing.
 */
export function validateReceiptExtraction(
  rawItems: ScannedReceiptItem[],
  summary: ReceiptSummaryTotals
): { items: ScannedReceiptItem[]; validation: ReceiptValidationReport } {
  const items = rawItems.map((raw) => {
    const productName = cleanScannedProductName(raw.productName);
    const qty = Math.min(9999, Math.max(1, Math.floor(Number(raw.quantity)) || 1));
    let price = parseReceiptPrice(raw.price);
    const printedTotal =
      raw.lineTotal !== undefined && raw.lineTotal !== null
        ? parseReceiptPrice(raw.lineTotal)
        : 0;

    let uncertain = Boolean(raw.uncertain);
    let uncertaintyReason = raw.uncertaintyReason?.trim() || undefined;

    if (!productName || productName.length < 2) {
      uncertain = true;
      uncertaintyReason = uncertaintyReason || 'Item name could not be read clearly.';
    }

    if (price <= 0 && printedTotal > 0) {
      price = Math.round((printedTotal / qty) * 100) / 100;
      uncertain = true;
      uncertaintyReason = uncertaintyReason || 'Unit price derived from line total — please verify.';
    } else if (price <= 0) {
      uncertain = true;
      uncertaintyReason = uncertaintyReason || 'Price was unreadable — enter manually.';
    }

    const lineTotal =
      printedTotal > 0 ? printedTotal : Math.round(price * qty * 100) / 100;

    // Cross-check quantity × unitPrice against printed lineTotal
    if (price > 0 && printedTotal > 0) {
      const computed = Math.round(price * qty * 100) / 100;
      const diff = Math.abs(computed - printedTotal);
      const tolerance = Math.max(0.5, printedTotal * 0.02);

      if (diff > tolerance) {
        // Common mistake: printed lineTotal was placed into unitPrice when qty > 1
        if (qty > 1 && Math.abs(price - printedTotal) <= Math.max(0.5, printedTotal * 0.02)) {
          price = Math.round((printedTotal / qty) * 100) / 100;
        } else {
          uncertain = true;
          uncertaintyReason =
            uncertaintyReason ||
            `Check math: ${qty} × ${price} ≠ printed ${printedTotal}`;
        }
      }
    }

    return {
      productName,
      price,
      quantity: qty,
      lineTotal,
      ...(uncertain ? { uncertain: true, uncertaintyReason } : {}),
    };
  });

  const itemsSum = Math.round(
    items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100
  ) / 100;

  const subtotal = summary.subtotal && summary.subtotal > 0 ? summary.subtotal : null;
  const tax = summary.tax && summary.tax > 0 ? summary.tax : 0;
  const discount = summary.discount && summary.discount > 0 ? summary.discount : 0;
  const grandTotal =
    summary.grandTotal && summary.grandTotal > 0 ? summary.grandTotal : null;

  // Prefer printed subtotal; otherwise back-calculate pre-tax/pre-discount total from grandTotal
  let expectedSubtotal: number | null = subtotal;
  if (expectedSubtotal === null && grandTotal !== null) {
    if (tax > 0 || discount > 0) {
      const derived = Math.round((grandTotal - tax + discount) * 100) / 100;
      if (derived > 0) expectedSubtotal = derived;
    } else {
      expectedSubtotal = grandTotal;
    }
  }

  if (expectedSubtotal === null || expectedSubtotal <= 0 || items.length === 0) {
    return {
      items,
      validation: {
        itemsSum,
        expectedSubtotal: null,
        diff: null,
        status: 'unknown',
        message: 'No receipt subtotal detected to cross-check.',
      },
    };
  }

  const diff = Math.round((itemsSum - expectedSubtotal) * 100) / 100;
  const tolerance = Math.max(1.0, expectedSubtotal * 0.015);

  if (Math.abs(diff) <= tolerance) {
    return {
      items,
      validation: {
        itemsSum,
        expectedSubtotal,
        diff,
        status: 'match',
        message: 'Extracted items match the receipt subtotal.',
      },
    };
  }

  return {
    items,
    validation: {
      itemsSum,
      expectedSubtotal,
      diff,
      status: 'mismatch',
      message:
        diff < 0
          ? `Items total is ${Math.abs(diff).toFixed(2)} lower than receipt subtotal — check for missing or misread items.`
          : `Items total is ${Math.abs(diff).toFixed(2)} higher than receipt subtotal — check prices, quantities, or tax/discount lines.`,
    },
  };
}

function stripLeadingSerialFromLine(line: string): string {
  return line
    .replace(/^(?:s(?:r|l)?\.?\s*no\.?\s*[:.#\-]?\s*\d{1,4}\s*[.):\-–—]?\s+)/i, '')
    .replace(/^(?:#\s*\d{1,4}|\(\d{1,4}\)|\[\d{1,4}\]|\d{1,3}\s*[.):\-–—])\s*/i, '')
    .replace(/^\d{1,3}\s+(?=\d{4,16}\s+[A-Za-z])/i, '')
    .replace(/^\d{4,16}\s+(?=[A-Za-z]{2,})/i, '')
    .replace(/^\d{1,2}\s+(?=[A-Za-z]{2,})/i, '')
    .trim();
}

function extractInlineQty(segment: string): { text: string; qty: number } {
  let text = segment;
  let qty = 0;

  // "Qty 3", "Qty: 3", "Q:3"
  const m1 = text.match(/\b(?:qty|quantity|qnty)\s*[:.\-=]?\s*(\d{1,3})\b/i);
  if (m1) {
    qty = Math.min(999, Math.max(1, Math.floor(Number(m1[1]) || 1)));
    text = text.replace(m1[0], ' ');
  }

  // "2 pcs", "3 nos", "2 pkts" (never matches 500g, 1kg, 2L, 250ml!)
  if (!qty) {
    const m2 = text.match(new RegExp(`\\b(\\d{1,3})\\s*${COUNT_UNITS_RE}\\b\\.?`, 'i'));
    if (m2) {
      qty = Math.min(999, Math.max(1, Math.floor(Number(m2[1]) || 1)));
      text = text.replace(m2[0], ' ');
    }
  }

  // "2x ", "2 x ", " x2" (only before/after product name, never touching 2x3m sizes)
  if (!qty) {
    const m3 = text.match(/(?:^|\s)(\d{1,3})\s*[xX×]\s+(?=[A-Za-z])|\s+[xX×]\s*(\d{1,3})(?=\s|$)/);
    if (m3) {
      const val = m3[1] || m3[2];
      qty = Math.min(999, Math.max(1, Math.floor(Number(val) || 1)));
      text = text.replace(m3[0], ' ');
    }
  }

  return { text: text.replace(/\s+/g, ' ').trim(), qty };
}

function extractSummaryTotals(lines: string[]): ReceiptSummaryTotals {
  let subtotal: number | null = null;
  let discount: number | null = null;
  let tax: number = 0;
  let hasTax = false;
  let grandTotal: number | null = null;

  const amountTailRe = /(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s*(?:₹|\$|€|£|\/-)?\s*$/i;

  for (const line of lines) {
    const m = line.match(amountTailRe);
    if (!m) continue;
    const amt = parseReceiptPrice(m[1]);
    if (amt <= 0) continue;

    if (/\bsub\s*-?\s*total\b/i.test(line)) {
      subtotal = amt;
    } else if (/\b(grand\s*-?\s*total|net\s*-?\s*total|total\s+payable|net\s+payable|bill\s+total|amount\s+payable|total\s+amount)\b/i.test(line)) {
      grandTotal = amt;
    } else if (/^\s*total\b/i.test(line) && !/\b(qty|items?|pcs|units?|tax|gst|disc)\b/i.test(line)) {
      if (grandTotal === null || amt >= grandTotal) grandTotal = amt;
    } else if (/\b(cgst|sgst|igst|utgst|gst|vat|cess|service\s+charge)\b/i.test(line) && !/\b(gstin|gst\s*no)\b/i.test(line)) {
      // Avoid grabbing tax percentage as the amount (require decimal or explicit currency or larger value)
      if (!/%/.test(m[0]) && !/^\s*\d+(\.\d+)?\s*%/.test(line.slice(line.length - m[0].length - 1))) {
        tax += amt;
        hasTax = true;
      }
    } else if (/\b(discount|disc\.?|less\s*:)\b/i.test(line)) {
      discount = (discount || 0) + amt;
    }
  }

  return {
    subtotal,
    discount: discount ? Math.round(discount * 100) / 100 : null,
    tax: hasTax ? Math.round(tax * 100) / 100 : null,
    grandTotal,
  };
}

function parseItemDetailLine(
  line: string
): { price: number; quantity: number; lineTotal: number; uncertain?: boolean; reason?: string } | null {
  // Matches standalone qty/price line in 2-line receipts:
  // "2 x 45.00   90.00", "2x100 = 200", "Qty 3  ₹50.00  ₹150.00", "1kg @ 140/kg  140.00"
  const m1 = line.match(
    /^\s*(?:qty|quantity|q)?\s*[:.\-]?\s*(\d{1,3})\s*[xX×*]\s*(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s*(?:=?\s*(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*))?\s*(?:\/-)?\s*$/i
  );
  if (m1) {
    const qty = Math.min(999, Math.max(1, Math.floor(Number(m1[1]) || 1)));
    const rate = parseReceiptPrice(m1[2]);
    const total = m1[3] ? parseReceiptPrice(m1[3]) : Math.round(rate * qty * 100) / 100;
    if (rate > 0) return { price: rate, quantity: qty, lineTotal: total };
  }

  // "Qty 2   ₹40.00   ₹80.00" or "Qty: 2  80.00"
  const m2 = line.match(
    /^\s*(?:qty|quantity)\s*[:.\-=]?\s*(\d{1,3})\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)(?:\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*))?\s*(?:\/-)?\s*$/i
  );
  if (m2) {
    const qty = Math.min(999, Math.max(1, Math.floor(Number(m2[1]) || 1)));
    const first = parseReceiptPrice(m2[2]);
    const second = m2[3] ? parseReceiptPrice(m2[3]) : 0;
    if (first > 0) {
      if (second > 0) {
        return { price: first, quantity: qty, lineTotal: second };
      }
      const unit = qty > 1 ? Math.round((first / qty) * 100) / 100 : first;
      return { price: unit, quantity: qty, lineTotal: first };
    }
  }

  // "500g @ 180/kg   90.00" -> treat as 1 measured line item with price = lineTotal
  const m3 = line.match(
    /^\s*\d+(?:\.\d+)?\s*(?:kg|g|gm|gms|l|ltr|ml)\s*@\s*(?:₹|\$|€|£|Rs\.?|INR)?\s*\d[\d.,Oo]*(?:\/(?:kg|g|gm|l|ltr|ml))?\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s*(?:\/-)?\s*$/i
  );
  if (m3) {
    const total = parseReceiptPrice(m3[1]);
    if (total > 0) return { price: total, quantity: 1, lineTotal: total };
  }

  // Pure column detail line: "2   45.00   90.00" (Qty Rate Total)
  const m4 = line.match(
    /^\s*(\d{1,3})\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s*(?:\/-)?\s*$/i
  );
  if (m4) {
    const qty = Math.floor(Number(m4[1]));
    const rate = parseReceiptPrice(m4[2]);
    const total = parseReceiptPrice(m4[3]);
    if (qty >= 1 && qty <= 999 && rate > 0 && total > 0) {
      const ok = Math.abs(qty * rate - total) <= Math.max(1.5, total * 0.08);
      return {
        price: rate,
        quantity: qty,
        lineTotal: total,
        ...(ok ? {} : { uncertain: true, reason: `Check math: ${qty} × ${rate} ≠ ${total}` }),
      };
    }
  }

  return null;
}

export function parseReceiptLinesWithSummary(rawText: string): {
  items: ScannedReceiptItem[];
  summary: ReceiptSummaryTotals;
  validation: ReceiptValidationReport;
} {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/\t/g, ' ').replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 2);

  const summary = extractSummaryTotals(lines);
  const rawItems: ScannedReceiptItem[] = [];
  const seenKeys = new Set<string>();
  let pendingItemName: string | null = null;

  const pushUnique = (item: ScannedReceiptItem) => {
    const cleanName = cleanScannedProductName(item.productName);
    if (cleanName.length < 2 || !/[A-Za-z]{2,}/.test(cleanName)) return;
    if (!Number.isFinite(item.price) || item.price <= 0) return;
    const qty = Math.min(9999, Math.max(1, Math.floor(item.quantity) || 1));
    const roundedPrice = Math.round(item.price * 100) / 100;
    const lineTotal =
      item.lineTotal && item.lineTotal > 0
        ? Math.round(item.lineTotal * 100) / 100
        : Math.round(roundedPrice * qty * 100) / 100;
    const dedupeKey = `${cleanName.toLowerCase()}|${roundedPrice}|${qty}|${lineTotal}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    rawItems.push({ ...item, productName: cleanName, price: roundedPrice, quantity: qty, lineTotal });
  };

  for (const normalized of lines) {
    if (SKIP_LINE_PATTERNS.some((re) => re.test(normalized))) {
      pendingItemName = null;
      continue;
    }
    if (/^\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}/.test(normalized)) {
      pendingItemName = null;
      continue;
    }
    if (/^\d{1,2}:\d{2}\s*(?:am|pm)?/i.test(normalized)) {
      pendingItemName = null;
      continue;
    }
    if (/^\s*\d+(\.\d+)?\s*%/.test(normalized)) {
      continue;
    }

    // Check if this line is a detail line belonging to a pending previous item-name line (2-line Indian receipts)
    if (pendingItemName) {
      const detail = parseItemDetailLine(normalized);
      if (detail) {
        pushUnique({
          productName: pendingItemName,
          price: detail.price,
          quantity: detail.quantity,
          lineTotal: detail.lineTotal,
          uncertain: detail.uncertain,
          uncertaintyReason: detail.reason,
        });
        pendingItemName = null;
        continue;
      }
    }

    if (!/[A-Za-z]{2,}/.test(normalized)) {
      continue;
    }

    const line = stripLeadingSerialFromLine(normalized);
    if (!line || !/[A-Za-z]{2,}/.test(line)) continue;

    // Pattern 1: "Item Name 2x100" / "Item Name 2 x 45.00 = 90.00" / "Item Name 1x50 50.00"
    const p1 = line.match(
      /^(.+?)\s+(\d{1,3})\s*[xX×*]\s*(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s*(?:=?\s*(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*))?\s*(?:\/-)?\s*$/i
    );
    if (p1) {
      const qty = Math.min(999, Math.max(1, Math.floor(Number(p1[2]) || 1)));
      const unitPrice = parseReceiptPrice(p1[3]);
      const lineTotal = p1[4]
        ? parseReceiptPrice(p1[4])
        : Math.round(unitPrice * qty * 100) / 100;
      if (unitPrice > 0) {
        pushUnique({ productName: p1[1], price: unitPrice, quantity: qty, lineTotal });
        pendingItemName = null;
        continue;
      }
    }

    // Pattern 2: "2x Item Name 45.00" / "2 x Item Name 45.00 90.00"
    const p2 = line.match(
      /^(\d{1,3})\s*[xX×*]\s+(.+?)\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)(?:\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*))?\s*(?:\/-)?\s*$/i
    );
    if (p2) {
      const qty = Math.min(999, Math.max(1, Math.floor(Number(p2[1]) || 1)));
      const firstAmt = parseReceiptPrice(p2[3]);
      const secondAmt = p2[4] ? parseReceiptPrice(p2[4]) : 0;
      const unitPrice =
        secondAmt > 0
          ? firstAmt
          : qty > 1 && firstAmt > 0
            ? Math.round((firstAmt / qty) * 100) / 100
            : firstAmt;
      const lineTotal = secondAmt > 0 ? secondAmt : firstAmt;
      if (unitPrice > 0) {
        pushUnique({ productName: p2[2], price: unitPrice, quantity: qty, lineTotal });
        pendingItemName = null;
        continue;
      }
    }

    // Pattern 3: "Item Name Qty 3 ₹50.00 ₹150.00" or "Item Name Qty: 3 150.00"
    const pQty = line.match(
      /^(.+?)\s+(?:qty|quantity|qnty)\s*[:.\-=]?\s*(\d{1,3})\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)(?:\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*))?\s*(?:\/-)?\s*$/i
    );
    if (pQty) {
      const qty = Math.min(999, Math.max(1, Math.floor(Number(pQty[2]) || 1)));
      const first = parseReceiptPrice(pQty[3]);
      const second = pQty[4] ? parseReceiptPrice(pQty[4]) : 0;
      if (first > 0) {
        const unitPrice =
          second > 0 ? first : qty > 1 ? Math.round((first / qty) * 100) / 100 : first;
        const lineTotal = second > 0 ? second : first;
        pushUnique({ productName: pQty[1], price: unitPrice, quantity: qty, lineTotal });
        pendingItemName = null;
        continue;
      }
    }

    // Pattern 4: Measured item with "@ rate" (e.g. "Tomatoes 500g @ 60/kg = 30.00" or "Oil 2L @ 140 280.00")
    const pMeas = line.match(
      /^(.+?)\s*@\s*(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)(?:\/(?:kg|g|gm|gms|l|ltr|ml|pc|pcs|no|nos))?\s*=?\s*(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s*(?:\/-)?\s*$/i
    );
    if (pMeas) {
      const total = parseReceiptPrice(pMeas[3]);
      if (total > 0) {
        pushUnique({ productName: pMeas[1], price: total, quantity: 1, lineTotal: total });
        pendingItemName = null;
        continue;
      }
    }

    // Pattern 5: 4-column table "Item Name   Qty   UnitRate   LineTotal"
    const p5 = line.match(
      /^(.+?)\s+(\d{1,3})\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s*(?:\/-)?\s*$/i
    );
    if (p5) {
      const qty = Math.floor(Number(p5[2]));
      const rate = parseReceiptPrice(p5[3]);
      const total = parseReceiptPrice(p5[4]);
      if (qty >= 1 && qty <= 999 && rate > 0 && total > 0) {
        const mathOk = Math.abs(qty * rate - total) <= Math.max(1.5, total * 0.08);
        if (mathOk) {
          pushUnique({ productName: p5[1], price: rate, quantity: qty, lineTotal: total });
          pendingItemName = null;
          continue;
        }
      }
    }

    // Pattern 6: 4-column reversed "Item Name   UnitRate   Qty   LineTotal"
    const p6Rev = line.match(
      /^(.+?)\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s+(\d{1,3})\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s*(?:\/-)?\s*$/i
    );
    if (p6Rev) {
      const rate = parseReceiptPrice(p6Rev[2]);
      const qty = Math.floor(Number(p6Rev[3]));
      const total = parseReceiptPrice(p6Rev[4]);
      if (
        qty >= 1 &&
        qty <= 999 &&
        rate > 0 &&
        total > 0 &&
        Math.abs(qty * rate - total) <= Math.max(1.5, total * 0.08)
      ) {
        pushUnique({ productName: p6Rev[1], price: rate, quantity: qty, lineTotal: total });
        pendingItemName = null;
        continue;
      }
    }

    // Pattern 7: "Item Name   Qty   LineTotal" (e.g. "Cold Coffee 2 160.00")
    const p7 = line.match(
      /^(.+?)\s+(\d{1,2})\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*(?:[.,]\d{1,2}))\s*(?:₹|\$|€|£|\/-)?\s*$/i
    );
    if (p7) {
      const qty = Math.floor(Number(p7[2]));
      const total = parseReceiptPrice(p7[3]);
      const { text: strippedName, qty: inlineQty } = extractInlineQty(p7[1]);
      if (qty >= 1 && qty <= 50 && total > 0 && /[A-Za-z]{2,}/.test(strippedName)) {
        const finalQty = inlineQty || qty;
        const unitPrice =
          finalQty > 1 ? Math.round((total / finalQty) * 100) / 100 : total;
        pushUnique({ productName: strippedName, price: unitPrice, quantity: finalQty, lineTotal: total });
        pendingItemName = null;
        continue;
      }
    }

    // Pattern 8: "Item Name   Price" (trailing single price, preserves 500g / 1kg / 2L!)
    const p8 = line.match(
      /^(.+?)\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s*(?:₹|\$|€|£|\/-)?\s*$/i
    );
    if (p8) {
      const rawPrice = p8[2];
      const hasDecimal = /[.,]\d{1,2}$/.test(rawPrice);
      const hasCurrency = /[₹$€£]|rs\.?|inr|\/-/i.test(line);
      const price = parseReceiptPrice(rawPrice);

      const looksLikeYear = !hasDecimal && !hasCurrency && price >= 1990 && price <= 2035;
      const looksLikeCode = !hasDecimal && !hasCurrency && price > 50000;
      if (!looksLikeYear && !looksLikeCode && price > 0) {
        const { text: strippedName, qty: inlineQty } = extractInlineQty(p8[1]);
        const finalQty = inlineQty || 1;
        // Single number on line: treat as lineTotal if inlineQty > 1 so unitPrice = lineTotal / qty
        const unitPrice =
          finalQty > 1 ? Math.round((price / finalQty) * 100) / 100 : price;
        pushUnique({
          productName: strippedName,
          price: unitPrice,
          quantity: finalQty,
          lineTotal: price,
        });
        pendingItemName = null;
        continue;
      }
    }

    // Otherwise, remember as possible item-name line for a 2-line receipt entry
    // (Skip obvious store-header/slogan lines containing no digits & longer than 45 chars)
    if (line.length <= 55 && !/\b(ltd|pvt|inc|store|mart|supermarket|cafe|restaurant|bakery|pharmacy|street|road|nagar|sector|floor|opp|near|city|india)\b/i.test(line)) {
      pendingItemName = line;
    } else {
      pendingItemName = null;
    }
  }

  const { items, validation } = validateReceiptExtraction(rawItems.slice(0, 50), summary);
  return { items, summary, validation };
}

export function parseReceiptLines(rawText: string): ScannedReceiptItem[] {
  return parseReceiptLinesWithSummary(rawText).items;
}

/**
 * Estimates small tilt angle (-10° to +10°) via horizontal projection variance
 * on a lightweight downscaled binary copy, helping tilted phone photos read straight.
 */
function estimateDeskewAngle(source: Uint8Array, w: number, h: number): number {
  const maxSampleW = 240;
  const step = Math.max(1, Math.floor(w / maxSampleW));
  const sw = Math.max(1, Math.floor(w / step));
  const sh = Math.max(1, Math.floor(h / step));

  // Collect dark-ink sample coordinates (capped for speed on mobile CPUs)
  const ptsX: number[] = [];
  const ptsY: number[] = [];
  const cx = sw / 2;
  const cy = sh / 2;

  for (let y = 2; y < sh - 2; y++) {
    for (let x = 2; x < sw - 2; x++) {
      if (source[y * step * w + x * step] < 140) {
        ptsX.push(x - cx);
        ptsY.push(y - cy);
      }
    }
  }
  if (ptsX.length < 150 || ptsX.length > 25000) return 0;

  let bestAngle = 0;
  let bestScore = -1;
  const bins = new Float32Array(sh + 40);

  for (let deg = -10; deg <= 10; deg += 1) {
    const rad = (deg * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    bins.fill(0);

    for (let i = 0; i < ptsX.length; i += 2) {
      const ry = Math.round(ptsX[i] * sinA + ptsY[i] * cosA + cy + 20);
      if (ry >= 0 && ry < bins.length) bins[ry] += 1;
    }

    let score = 0;
    for (let i = 1; i < bins.length; i++) {
      const diff = bins[i] - bins[i - 1];
      score += diff * diff;
    }
    if (score > bestScore) {
      bestScore = score;
      bestAngle = deg;
    }
  }

  // Only rotate when the tilt is meaningful (>= 1°)
  return Math.abs(bestAngle) >= 1 ? bestAngle : 0;
}

/**
 * Adaptive illumination normalization + optional deskew using an integral image.
 * Fixes uneven phone camera shadows, low-light indoor bulbs, folded creases,
 * tilted framing, and faded thermal ink so Tesseract reads receipts cleanly.
 */
async function preprocessForOcr(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onerror = () => resolve(dataUrl);
    img.onload = () => {
      try {
        const longest = Math.max(img.width, img.height);
        const scale =
          longest < 1200
            ? Math.min(2.2, 1600 / Math.max(1, longest))
            : Math.min(1, 1800 / longest);

        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);

        const imageData = ctx.getImageData(0, 0, w, h);
        const d = imageData.data;
        const pixelCount = w * h;
        const gray = new Uint8Array(pixelCount);

        for (let i = 0; i < pixelCount; i++) {
          const p = i * 4;
          gray[i] = Math.round(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]);
        }

        const stride = w + 1;
        const integral = new Float64Array(stride * (h + 1));
        for (let y = 0; y < h; y++) {
          let rowSum = 0;
          const baseIdx = y * w;
          const intRow = (y + 1) * stride;
          const prevRow = y * stride;
          for (let x = 0; x < w; x++) {
            rowSum += gray[baseIdx + x];
            integral[intRow + x + 1] = integral[prevRow + x + 1] + rowSum;
          }
        }

        const radius = Math.max(12, Math.min(48, Math.floor(w / 18)));
        const binary = new Uint8Array(pixelCount);
        for (let y = 0; y < h; y++) {
          const y1 = Math.max(0, y - radius);
          const y2 = Math.min(h - 1, y + radius);
          const row1 = y1 * stride;
          const row2 = (y2 + 1) * stride;
          for (let x = 0; x < w; x++) {
            const x1 = Math.max(0, x - radius);
            const x2 = Math.min(w - 1, x + radius);
            const area = (x2 - x1 + 1) * (y2 - y1 + 1);
            const sum =
              integral[row2 + x2 + 1] -
              integral[row1 + x2 + 1] -
              integral[row2 + x1] +
              integral[row1 + x1];
            const localMean = sum / area;
            const val = gray[y * w + x];

            let out: number;
            if (localMean > 15 && val < localMean * 0.85) {
              const ratio = val / localMean;
              out = Math.max(0, Math.min(255, Math.round((ratio - 0.44) * 320)));
            } else {
              out = Math.min(255, Math.round((val / Math.max(1, localMean)) * 248));
              if (out > 220) out = 255;
            }

            binary[y * w + x] = out;
            const p = (y * w + x) * 4;
            d[p] = out;
            d[p + 1] = out;
            d[p + 2] = out;
          }
        }

        ctx.putImageData(imageData, 0, 0);

        const skewDeg = estimateDeskewAngle(binary, w, h);
        if (skewDeg !== 0) {
          const outCanvas = document.createElement('canvas');
          outCanvas.width = w;
          outCanvas.height = h;
          const octx = outCanvas.getContext('2d');
          if (octx) {
            octx.fillStyle = '#FFFFFF';
            octx.fillRect(0, 0, w, h);
            octx.translate(w / 2, h / 2);
            octx.rotate((skewDeg * Math.PI) / 180);
            octx.drawImage(canvas, -w / 2, -h / 2);
            resolve(outCanvas.toDataURL('image/png'));
            return;
          }
        }

        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.src = dataUrl;
  });
}

export async function scanReceiptLocally(
  dataUrl: string,
  onProgress?: (label: string) => void
): Promise<ReceiptOcrResult> {
  onProgress?.('Enhancing receipt photo...');
  const processedUrl = await preprocessForOcr(dataUrl);

  const { createWorker, PSM } = await import('tesseract.js');
  onProgress?.('Reading receipt on device...');
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        const pct = Math.round(m.progress * 100);
        onProgress?.(`Reading receipt on device (${pct}%)...`);
      }
    },
  });

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      preserve_interword_spaces: '1',
    });

    const result = await worker.recognize(processedUrl);
    const rawText = result.data.text || '';
    const avgConf = Number(result.data.confidence) || 0;
    const { items, summary, validation } = parseReceiptLinesWithSummary(rawText);

    const confidence: ReceiptOcrResult['confidence'] =
      items.length > 0 && avgConf >= 72 && validation.status !== 'mismatch'
        ? 'high'
        : items.length > 0 && avgConf >= 42
          ? 'medium'
          : 'low';

    return { items, confidence, summary, validation };
  } finally {
    await worker.terminate();
  }
}
