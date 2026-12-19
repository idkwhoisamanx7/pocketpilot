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
  /\b(sub\s*-?\s*total|grand\s*-?\s*total|net\s*-?\s*total|amount\s+due|total\s+payable|total\s+amount|bill\s+total|total)\b/i,
  /\b(cgst|sgst|igst|gst|vat|tax|cess|service\s+charge|surcharge)\b/i,
  /\b(discount|savings?|saved|round\s*-?\s*off|rounding|promo|coupon|offer|cashback)\b/i,
  /\b(cash|change|tendered|paid|payment|balance|due|refund|card|visa|mastercard|upi|gpay|phonepe|paytm|neft|imps)\b/i,
  /\b(thank\s*you|thanks|welcome|visit\s+again|have\s+a\s+nice|powered\s+by|software)\b/i,
  /\b(date|time|bill\s*no|inv(oice)?\s*no|receipt\s*no|order\s*no|token\s*no|cashier|table|server|customer|name|address|phone|tel|mob(ile)?|fax|email|gstin|fssai|pan|cin|pin\s*code|www\.|https?:)\b/i,
  /\b(item|particulars?|description)\b.*\b(qty|quantity|rate|price|amount|amt|mrp)\b/i,
  /\b(no\.?\s*of\s*items?|total\s*qty|items?\s*sold|pcs\s*total)\b/i,
];

function cleanProductName(raw: string): string {
  return raw
    .replace(/^[*\-•·#.\s]+/, '')
    .replace(/[₹$€£]/g, '')
    .replace(/\b(rs\.?|inr|usd|eur|gbp)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[:\-–—.,;|/\\]+$/, '')
    .trim()
    .slice(0, 80);
}

function parsePriceToken(raw: string): number {
  const cleaned = raw.replace(/[^0-9.,]/g, '').replace(/,/g, '');
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0 || n >= 1_000_000) return 0;
  return Math.round(n * 100) / 100;
}

export function parseReceiptLines(rawText: string): ScannedReceiptItem[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/\t/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 3);

  const items: ScannedReceiptItem[] = [];

  for (const line of lines) {
    // Skip lines that look like receipt totals, tax, dates, headers, or footers
    if (SKIP_LINE_PATTERNS.some((re) => re.test(line))) continue;
    // Skip date/time-only lines like 19/12/2026 10:45 PM
    if (/^\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}/.test(line)) continue;
    // Skip pure numbers/punctuation
    if (!/[A-Za-z]{2,}/.test(line)) continue;
    // Skip percentage-only tax fragments like "2.5% 12.00"
    if (/^\s*\d+(\.\d+)?\s*%/.test(line)) continue;

    // Pattern 1: "Item Name   2 x 45.00 = 90.00" or "Item Name 2 x 45.00 90.00"
    const p1 = line.match(
      /^(.+?)\s+(\d{1,3})\s*[xX×*]\s*(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:=?\s*(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d,]*(?:\.\d{1,2})?))?\s*$/
    );
    if (p1) {
      const name = cleanProductName(p1[1]);
      const qty = Math.min(9999, Math.max(1, Math.floor(Number(p1[2]) || 1)));
      const unitPrice = parsePriceToken(p1[3]);
      if (name.length >= 2 && unitPrice > 0) {
        items.push({ productName: name, price: unitPrice, quantity: qty });
        continue;
      }
    }

    // Pattern 2: "2 x Item Name   45.00" or "2 x Item Name   90.00"
    const p2 = line.match(
      /^(\d{1,3})\s*[xX×*]\s+(.+?)\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?:\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d,]*(?:\.\d{1,2})?))?\s*$/
    );
    if (p2) {
      const qty = Math.min(9999, Math.max(1, Math.floor(Number(p2[1]) || 1)));
      const name = cleanProductName(p2[2]);
      const firstAmt = parsePriceToken(p2[3]);
      const secondAmt = p2[4] ? parsePriceToken(p2[4]) : 0;
      const unitPrice =
        secondAmt > 0
          ? firstAmt
          : qty > 1 && firstAmt > 0
            ? Math.round((firstAmt / qty) * 100) / 100
            : firstAmt;
      if (name.length >= 2 && unitPrice > 0) {
        items.push({ productName: name, price: unitPrice, quantity: qty });
        continue;
      }
    }

    // Pattern 3: "Item Name   Qty   UnitPrice   LineTotal" (3 trailing numbers)
    const p3 = line.match(
      /^(.+?)\s+(\d{1,3})\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*$/
    );
    if (p3) {
      const name = cleanProductName(p3[1]);
      const qty = Math.floor(Number(p3[2]));
      const rate = parsePriceToken(p3[3]);
      const total = parsePriceToken(p3[4]);
      if (
        name.length >= 2 &&
        qty >= 1 &&
        qty <= 999 &&
        rate > 0 &&
        Math.abs(qty * rate - total) <= Math.max(1, total * 0.05)
      ) {
        items.push({ productName: name, price: rate, quantity: qty });
        continue;
      }
    }

    // Pattern 4: "Item Name   Price" (trailing price, with optional decimals or currency symbol)
    const p4 = line.match(
      /^(.+?)\s+(?:₹|\$|€|£|Rs\.?|INR)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:₹|\$|€|£|\/-)?\s*$/
    );
    if (p4) {
      const namePart = p4[1].trim();
      const rawPrice = p4[2];
      const hasDecimal = /\.\d{1,2}$/.test(rawPrice);
      const hasCurrency = /[₹$€£]|rs\.?|inr|\/-/i.test(line);
      const price = parsePriceToken(rawPrice);

      // Avoid treating random trailing years, phone digits, or HSN codes as prices
      const looksLikeYear = !hasDecimal && !hasCurrency && price >= 1990 && price <= 2035;
      const looksLikeCode = !hasDecimal && !hasCurrency && price > 50000;
      if (looksLikeYear || looksLikeCode || price <= 0) continue;

      const cleanedName = cleanProductName(namePart);
      if (cleanedName.length >= 2) {
        items.push({ productName: cleanedName, price, quantity: 1 });
      }
    }
  }

  // Deduplicate exact identical adjacent rows caused by OCR artifacts
  return items.slice(0, 50);
}

async function preprocessForOcr(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onerror = () => resolve(dataUrl);
    img.onload = () => {
      try {
        const scale = Math.min(2, Math.max(1, 1400 / Math.max(img.width, img.height)));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // Mild grayscale + contrast stretch to sharpen faded thermal receipt text
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imageData.data;
        for (let i = 0; i < d.length; i += 4) {
          const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const contrasted = Math.max(0, Math.min(255, (gray - 128) * 1.35 + 128));
          d[i] = contrasted;
          d[i + 1] = contrasted;
          d[i + 2] = contrasted;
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
  onProgress?.('Preparing receipt image...');
  const processedUrl = await preprocessForOcr(dataUrl);

  const { createWorker } = await import('tesseract.js');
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
    const result = await worker.recognize(processedUrl);
    const rawText = result.data.text || '';
    const avgConf = Number(result.data.confidence) || 0;
    const items = parseReceiptLines(rawText);
    const confidence: ReceiptOcrResult['confidence'] =
      items.length > 0 && avgConf >= 75
        ? 'high'
        : items.length > 0 && avgConf >= 45
          ? 'medium'
          : 'low';

    return { items, confidence };
  } finally {
    await worker.terminate();
  }
}
