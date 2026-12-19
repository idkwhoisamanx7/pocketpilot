export interface ScannedReceiptItem {
  productName: string;
  price: number;
  quantity: number;
}

export interface ReceiptOcrResult {
  items: ScannedReceiptItem[];
  confidence: 'high' | 'medium' | 'low';
}

const SKIP_LINE_PATTERNS: RegExp[] = [
  /\b(sub\s*-?\s*total|grand\s*-?\s*total|net\s*-?\s*total|gross\s*-?\s*total|amount\s+due|total\s+payable|net\s+payable|net\s+amt|gross\s+amt|total\s+amount|bill\s+total|bill\s+amount|total)\b/i,
  /\b(cgst|sgst|igst|utgst|gst|vat|tax|cess|service\s+charge|surcharge|convenience\s+fee|delivery\s+charge|packing\s+charge|container\s+charge)\b/i,
  /\b(discount|disc\.?|savings?|saved|round\s*-?\s*off|rounding|promo|coupon|offer|cashback|less\s*:)\b/i,
  /\b(cash|change|tendered|paid|payment|balance|due|refund|card|visa|mastercard|rupay|maestro|amex|upi|gpay|phonepe|paytm|neft|imps|rtgs|wallet|auth\s*code|txn|rrn)\b/i,
  /\b(thank\s*you|thanks|welcome|visit\s+again|have\s+a\s+nice|powered\s+by|software|computer\s+generated|subject\s+to|e\.?\s*&\s*o\.?\s*e)\b/i,
  /\b(date|time|bill\s*no|inv(oice)?\s*no|receipt\s*no|order\s*(no|id)|token\s*no|ref\s*no|cashier|table|server|customer|cust\.?|guest|waiter|counter|terminal|pos\s*id|op\s*:|reg\s*:|address|phone|ph\s*:|tel\s*:|mob(ile)?|fax|email|e-?mail|gstin|gst\s*no|fssai|pan\s*no|cin\s*no|tin\s*no|dl\s*no|pin\s*code|www\.|https?:)\b/i,
  /\b(item|particulars?|description|product|name)\b.*\b(qty|quantity|rate|price|amount|amt|mrp)\b/i,
  /\b(s\.?\s*no|sr\.?\s*no|sl\.?\s*no)\b.*\b(item|particular|desc|name|qty|rate|amt)\b/i,
  /\b(no\.?\s*of\s*items?|total\s*qty|total\s*items?|total\s*pcs|items?\s*sold|pcs\s*total|qty\s*total)\b/i,
  /^(batch|exp(iry)?|mfg|hsn|sac|barcode|mrp\s*:|rate\s*:|qty\s*:|items?\s*:)/i,
];

const KEEP_ACRONYMS = new Set([
  'UPI',
  'GST',
  'LED',
  'LCD',
  'USB',
  'DVD',
  'AC',
  'TV',
  'ID',
  'A4',
  'A3',
  'XL',
  'XXL',
  'XXXL',
  'SM',
  'MD',
  'LG',
  'HD',
  'HP',
  'BBQ',
  'BLT',
  'VIP',
  'DIY',
  'OTC',
  'ORS',
  'SPF',
  'UV',
  'PDF',
  'SIM',
  'ATM',
]);

// Words where a trailing small digit may actually belong to the product name
const NAME_NUMBER_PREFIX_RE =
  /\b(no|number|type|size|pack|star|day|tier|class|grade|pro|max|gen|part|vol|ver|version|sec|ch|plus|ultra|mini|mega|layer|ply|in|step|level|stage|gen|mode|series|line|mark|mk|v)$/i;

function fixCommonOcrWordGlitches(text: string): string {
  return text
    .split(' ')
    .map((word) => {
      // Fix OCR pipe inside letters: Mi|k -> Milk
      let w = word.replace(/([A-Za-z])\|([A-Za-z])/g, '$1l$2');
      // Fix OCR '1' inside lowercase alphabetic words: Mi1k -> Milk, Co1d -> Cold
      w = w.replace(/([A-Za-z])1([a-z]+)/g, '$1l$2');
      // Fix OCR '0' between letters: C0ffee -> Coffee, S0da -> Soda
      w = w.replace(/([A-Za-z])0([A-Za-z])/g, (_, a, b) =>
        a === a.toUpperCase() && b === b.toUpperCase() && word.length > 2
          ? `${a}O${b}`
          : `${a}o${b}`
      );
      // Fix OCR leading '5' before lowercase word: 5ugar -> Sugar
      if (/^5[a-z]{3,}$/.test(w)) {
        w = 'S' + w.slice(1);
      }
      return w;
    })
    .join(' ');
}

function toReadableTitleCase(text: string): string {
  // Only normalize casing if the text is predominantly ALL CAPS (typical thermal receipt)
  const letters = text.replace(/[^A-Za-z]/g, '');
  const upperCount = text.replace(/[^A-Z]/g, '').length;
  if (letters.length < 3 || upperCount / letters.length < 0.78) {
    return text;
  }

  return text
    .split(' ')
    .map((word, idx) => {
      const bare = word.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      if (KEEP_ACRONYMS.has(bare)) return word.toUpperCase();
      // Preserve compact measurement tokens like 500ML, 1KG, 250GM
      if (/^\d+(ML|L|GM|G|KG)$/i.test(bare)) return word.toLowerCase();
      if (
        idx > 0 &&
        ['OF', 'AND', 'THE', 'IN', 'FOR', 'WITH', 'TO', 'A', 'AN'].includes(bare)
      ) {
        return word.toLowerCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Strips leading serial numbers, barcodes/SKU/HSN codes, quantity prefixes/suffixes,
 * currency symbols, tax tags, and OCR noise so only the clean product name remains.
 * Safe to reuse on both server (AI post-processing) and client (OCR + form fill).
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
    .replace(/\b(rs\.?|inr|usd|eur|gbp)\b/gi, '')
    .replace(/\/-\s*$/, '')
    .trim();

  // Repeatedly strip leading serial numbers, bullets, SKU/HSN codes, and quantity markers
  for (let pass = 0; pass < 4; pass++) {
    const prev = name;
    name = name
      // Bullets / punctuation noise
      .replace(/^[*\-•·~_|]+/, '')
      .trim()
      // Explicit serial labels: "S.No 1", "Sr. No. 02:", "Sl 3", "Item 4 -", "No. 5"
      .replace(/^(?:s(?:r|l)?\.?\s*no\.?|item(?:\s*no\.?)?|no\.?|code|sku|hsn|sac)\s*[:.#\-]?\s*[A-Z0-9]{1,14}\s*[.):\-–—]?\s+/i, '')
      // Punctuated serial numbers: "1.", "01)", "(2)", "[3]", "#4", "1 -"
      .replace(/^(?:#\s*\d{1,4}|\(\d{1,4}\)|\[\d{1,4}\]|\d{1,4}\s*[.):\-–—])\s*/i, '')
      // Leading serial number followed by a barcode/SKU (e.g. "3 8901234567890 Amul Milk")
      .replace(/^\d{1,3}\s+(?=\d{4,16}\s+[A-Za-z])/i, '')
      // Leading long barcode / numeric item code (4+ digits before a product name)
      .replace(/^\d{4,16}\s+(?=[A-Za-z])/i, '')
      // Bare leading 1-3 digit serial number followed by a word (but NOT "5 Star" / "7Up" / "24x7" / "3 Idiots")
      .replace(/^\d{1,3}\s+(?=(?!star\b|up\b|days?\b|in\b|hrs?\b|hours?\b|mins?\b|way\b|d\b|g\b|kg\b|gm\b|ml\b|l\b|pack\b|pcs?\b|nos?\b)[A-Za-z]{2,})/i, '')
      // Leading quantity prefixes: "2x ", "2 x ", "x2 ", "Qty 2 ", "Qty: 2 - ", "2 pcs "
      .replace(/^(?:qty|quantity|q)\s*[:.\-=]?\s*\d{1,4}\s*(?:pcs?|nos?|pkts?|btls?|units?|ea|each|x|×)?\s*[.):\-–—]?\s*/i, '')
      .replace(/^\d{1,3}\s*[xX×*]\s+(?=[A-Za-z])/i, '')
      .replace(/^[xX×*]\s*\d{1,3}\s+(?=[A-Za-z])/i, '')
      .replace(/^\d{1,3}\s+(?:pcs?|nos?|pkts?|btls?|units?|ea|each|pairs?|sets?|boxes?|cans?|bottles?|packs?)\b\s*[:.\-–—]?\s*/i, '')
      .trim();

    if (name === prev) break;
  }

  // Repeatedly strip trailing quantity markers, tax tags, HSN codes, and stray symbols
  for (let pass = 0; pass < 4; pass++) {
    const prev = name;
    name = name
      // Trailing HSN / SKU / tax percentage tags
      .replace(/\s*\b(?:hsn|sac|sku|gst|cgst|sgst|igst|vat|tax)\b\s*[:.\-]?\s*\d*(?:\.\d+)?%?\s*$/i, '')
      .replace(/\s*\(\s*(?:h|t|gst|tax|\d+%?)\s*\)\s*$/i, '')
      .replace(/\s+\d+(?:\.\d+)?%\s*$/i, '')
      // Trailing quantity markers: "x 2", "×2", "(x2)", "Qty: 2", "Qty 2", "2 pcs", "3 nos"
      .replace(/\s*\(\s*(?:qty|q)?\s*[:.\-=]?\s*[xX×*]?\s*\d{1,3}\s*(?:pcs?|nos?|pkts?|btls?|units?|ea|each)?\s*\)\s*$/i, '')
      .replace(/\s*\[\s*(?:qty|q)?\s*[:.\-=]?\s*[xX×*]?\s*\d{1,3}\s*(?:pcs?|nos?|pkts?|btls?|units?|ea|each)?\s*\]\s*$/i, '')
      .replace(/\s+\b(?:qty|quantity)\b\s*[:.\-=]?\s*\d{1,4}\s*(?:pcs?|nos?|pkts?|btls?|units?|ea|each)?\s*$/i, '')
      .replace(/\s+[xX×*]\s*\d{1,3}\s*$/i, '')
      .replace(/\s+\d{1,3}\s*[xX×*]\s*$/i, '')
      .replace(/\s+\d{1,3}\s*(?:pcs?|nos?|pkts?|packets?|btls?|bottles?|units?|ea|each|pairs?|sets?|boxes?|cans?|qty)\b\.?\s*$/i, '')
      // Dangling quantity/unit labels left after column extraction (e.g. "Maggi Noodles Qty")
      .replace(/\s+\b(?:qty|quantity|qnty|nos?|pcs?)\b\.?\s*$/i, '')
      // Trailing punctuation / stray divider chars
      .replace(/[\s:\-–—.,;|/\\#*=+]+$/, '')
      .trim();

    if (name === prev) break;
  }

  // Strip a stray trailing bare quantity digit (e.g. "Cold Coffee 2" -> "Cold Coffee")
  // only when the preceding word does not legitimately take a number suffix
  const trailingNumMatch = name.match(/^(.+\s+)?([A-Za-z][A-Za-z&'’\-]{1,})\s+(\d{1,2})$/);
  if (trailingNumMatch) {
    const prevWord = trailingNumMatch[2];
    if (!NAME_NUMBER_PREFIX_RE.test(prevWord)) {
      name = `${trailingNumMatch[1] || ''}${prevWord}`.trim();
    }
  }

  // Collapse extra spaces & stray punctuation
  name = name
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s:\-–—.,;|/\\#]+|[\s:\-–—.,;|/\\#]+$/g, '')
    .trim();

  if (!name) return '';

  name = fixCommonOcrWordGlitches(name);
  name = toReadableTitleCase(name);

  return name.slice(0, 80);
}

function parsePriceToken(raw: string): number {
  let cleaned = String(raw || '')
    .replace(/[Oo]/g, '0')
    .replace(/[^0-9.,]/g, '');

  // Handle European/OCR decimal comma like "45,50" (single comma with 2 trailing digits)
  if (/^\d+,\d{2}$/.test(cleaned)) {
    cleaned = cleaned.replace(',', '.');
  } else {
    cleaned = cleaned.replace(/,/g, '');
  }

  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0 || n >= 1_000_000) return 0;
  return Math.round(n * 100) / 100;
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

  // "Qty 2" / "Qty: 2" / "Q:2"
  const m1 = text.match(/\b(?:qty|quantity)\s*[:.\-=]?\s*(\d{1,3})\b/i);
  if (m1) {
    qty = Math.min(999, Math.max(1, Math.floor(Number(m1[1]) || 1)));
    text = text.replace(m1[0], ' ');
  }

  // "2 pcs" / "3 nos" / "2 pkt"
  if (!qty) {
    const m2 = text.match(/\b(\d{1,3})\s*(?:pcs?|nos?|pkts?|packets?|btls?|bottles?|units?|ea|each)\b\.?/i);
    if (m2) {
      qty = Math.min(999, Math.max(1, Math.floor(Number(m2[1]) || 1)));
      text = text.replace(m2[0], ' ');
    }
  }

  // "2x " or " x2"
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

export function parseReceiptLines(rawText: string): ScannedReceiptItem[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/\t/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 3);

  const items: ScannedReceiptItem[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (rawName: string, unitPrice: number, quantity: number) => {
    const productName = cleanScannedProductName(rawName);
    if (productName.length < 2 || !/[A-Za-z]{2,}/.test(productName)) return;
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) return;
    const qty = Math.min(9999, Math.max(1, Math.floor(quantity) || 1));
    const roundedPrice = Math.round(unitPrice * 100) / 100;
    const dedupeKey = `${productName.toLowerCase()}|${roundedPrice}|${qty}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    items.push({ productName, price: roundedPrice, quantity: qty });
  };

  for (const originalLine of lines) {
    // Normalize common OCR currency glyphs
    const normalized = originalLine
      .replace(/[|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (SKIP_LINE_PATTERNS.some((re) => re.test(normalized))) continue;
    if (/^\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}/.test(normalized)) continue;
    if (/^\d{1,2}:\d{2}\s*(?:am|pm)?/i.test(normalized)) continue;
    if (!/[A-Za-z]{2,}/.test(normalized)) continue;
    if (/^\s*\d+(\.\d+)?\s*%/.test(normalized)) continue;

    // Strip leading serial number / item code first so column patterns match cleanly
    const line = stripLeadingSerialFromLine(normalized);
    if (!line || !/[A-Za-z]{2,}/.test(line)) continue;

    // Pattern 1: "Item Name   2 x 45.00 = 90.00" or "Item Name 2 x 45.00 90.00"
    const p1 = line.match(
      /^(.+?)\s+(\d{1,3})\s*[xX×*]\s*(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s*(?:=?\s*(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*))?\s*$/
    );
    if (p1) {
      const qty = Math.min(999, Math.max(1, Math.floor(Number(p1[2]) || 1)));
      const unitPrice = parsePriceToken(p1[3]);
      if (unitPrice > 0) {
        pushUnique(p1[1], unitPrice, qty);
        continue;
      }
    }

    // Pattern 2: "2 x Item Name   45.00" or "2 x Item Name   90.00"
    const p2 = line.match(
      /^(\d{1,3})\s*[xX×*]\s+(.+?)\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)(?:\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*))?\s*$/
    );
    if (p2) {
      const qty = Math.min(999, Math.max(1, Math.floor(Number(p2[1]) || 1)));
      const firstAmt = parsePriceToken(p2[3]);
      const secondAmt = p2[4] ? parsePriceToken(p2[4]) : 0;
      const unitPrice =
        secondAmt > 0
          ? firstAmt
          : qty > 1 && firstAmt > 0
            ? Math.round((firstAmt / qty) * 100) / 100
            : firstAmt;
      if (unitPrice > 0) {
        pushUnique(p2[2], unitPrice, qty);
        continue;
      }
    }

    // Pattern 3: 4-column table "Item Name   Qty   UnitRate   LineTotal"
    const p3 = line.match(
      /^(.+?)\s+(\d{1,3})\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s*$/
    );
    if (p3) {
      const qty = Math.floor(Number(p3[2]));
      const rate = parsePriceToken(p3[3]);
      const total = parsePriceToken(p3[4]);
      if (
        qty >= 1 &&
        qty <= 999 &&
        rate > 0 &&
        total > 0 &&
        Math.abs(qty * rate - total) <= Math.max(1.5, total * 0.08)
      ) {
        pushUnique(p3[1], rate, qty);
        continue;
      }
    }

    // Pattern 4: 4-column reversed "Item Name   UnitRate   Qty   LineTotal"
    const p4Rev = line.match(
      /^(.+?)\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s+(\d{1,3})\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s*$/
    );
    if (p4Rev) {
      const rate = parsePriceToken(p4Rev[2]);
      const qty = Math.floor(Number(p4Rev[3]));
      const total = parsePriceToken(p4Rev[4]);
      if (
        qty >= 1 &&
        qty <= 999 &&
        rate > 0 &&
        total > 0 &&
        Math.abs(qty * rate - total) <= Math.max(1.5, total * 0.08)
      ) {
        pushUnique(p4Rev[1], rate, qty);
        continue;
      }
    }

    // Pattern 5: "Item Name   Qty   LineTotal" (e.g. "Cold Coffee 2 160.00")
    const p5 = line.match(
      /^(.+?)\s+(\d{1,2})\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*(?:\.\d{1,2}))\s*(?:₹|\$|€|£|\/-)?\s*$/
    );
    if (p5) {
      const qty = Math.floor(Number(p5[2]));
      const total = parsePriceToken(p5[3]);
      const { text: strippedName, qty: inlineQty } = extractInlineQty(p5[1]);
      if (qty >= 1 && qty <= 50 && total > 0 && /[A-Za-z]{2,}/.test(strippedName)) {
        const finalQty = inlineQty || qty;
        const unitPrice =
          finalQty > 1 ? Math.round((total / finalQty) * 100) / 100 : total;
        pushUnique(strippedName, unitPrice, finalQty);
        continue;
      }
    }

    // Pattern 6: "Item Name   Price" (trailing price, with optional inline qty inside name)
    const p6 = line.match(
      /^(.+?)\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d.,Oo]*)\s*(?:₹|\$|€|£|\/-)?\s*$/
    );
    if (p6) {
      const rawPrice = p6[2];
      const hasDecimal = /[.,]\d{1,2}$/.test(rawPrice);
      const hasCurrency = /[₹$€£]|rs\.?|inr|\/-/i.test(line);
      const price = parsePriceToken(rawPrice);

      const looksLikeYear = !hasDecimal && !hasCurrency && price >= 1990 && price <= 2035;
      const looksLikeCode = !hasDecimal && !hasCurrency && price > 50000;
      if (looksLikeYear || looksLikeCode || price <= 0) continue;

      const { text: strippedName, qty: inlineQty } = extractInlineQty(p6[1]);
      const finalQty = inlineQty || 1;
      pushUnique(strippedName, price, finalQty);
    }
  }

  return items.slice(0, 50);
}

/**
 * Adaptive illumination normalization using an integral image.
 * Fixes uneven phone camera shadows, warm indoor lighting, and faded thermal paper
 * so Tesseract reads mobile receipt photos cleanly without blacking out shadowed areas.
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

        // Build integral image (Float64 for overflow safety on tall receipts)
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

        // Local window radius proportional to receipt width (~1/16th of width)
        const radius = Math.max(12, Math.min(48, Math.floor(w / 18)));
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

            // Illumination normalization + soft binarization preserving anti-aliased edges
            let out: number;
            if (localMean > 15 && val < localMean * 0.87) {
              // Dark ink stroke relative to local paper background
              const ratio = val / localMean;
              out = Math.max(0, Math.min(255, Math.round((ratio - 0.45) * 320)));
            } else {
              // Paper background -> crisp clean white
              out = Math.min(255, Math.round((val / Math.max(1, localMean)) * 248));
              if (out > 220) out = 255;
            }

            const p = (y * w + x) * 4;
            d[p] = out;
            d[p + 1] = out;
            d[p + 2] = out;
          }
        }

        ctx.putImageData(imageData, 0, 0);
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
    // SINGLE_BLOCK keeps horizontal receipt columns aligned line-by-line on mobile photos
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      preserve_interword_spaces: '1',
    });

    const result = await worker.recognize(processedUrl);
    const rawText = result.data.text || '';
    const avgConf = Number(result.data.confidence) || 0;
    const items = parseReceiptLines(rawText);
    const confidence: ReceiptOcrResult['confidence'] =
      items.length > 0 && avgConf >= 72
        ? 'high'
        : items.length > 0 && avgConf >= 42
          ? 'medium'
          : 'low';

    return { items, confidence };
  } finally {
    await worker.terminate();
  }
}
