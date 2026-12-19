import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { GEMINI_RECEIPT_MODEL, getGeminiClient } from '@/lib/gemini-server';
import {
  cleanScannedProductName,
  parseReceiptPrice,
  validateReceiptExtraction,
  type ReceiptSummaryTotals,
  type ScannedReceiptItem,
} from '@/lib/receipt-ocr';

const ReceiptScanSchema = z.object({
  imageBase64: z.string().min(32).max(10_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
});

function sanitizeJsonText(raw: string): string {
  const trimmed = raw.trim();
  const unfenced = trimmed.startsWith('```')
    ? trimmed
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
        .trim()
    : trimmed;
  const firstBrace = unfenced.indexOf('{');
  const lastBrace = unfenced.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return unfenced.slice(firstBrace, lastBrace + 1);
  }
  return unfenced;
}

function parseNumericPrice(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : 0;
  }
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9.,-]/g, '').replace(/,/g, '');
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : 0;
  }
  return 0;
}

function extractInteractionText(interaction: {
  output_text?: string | null;
  outputs?: Array<{ type?: string; text?: string }>;
}): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text;
  }
  if (Array.isArray(interaction.outputs)) {
    const textPart = interaction.outputs
      .map((part) => (part?.type === 'text' && typeof part.text === 'string' ? part.text : ''))
      .join('\n')
      .trim();
    if (textPart) return textPart;
  }
  return '';
}

export async function POST(req: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid upload payload. Please try a smaller receipt photo.' },
        { status: 400 }
      );
    }

    const parsed = ReceiptScanSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            'Please upload a valid JPEG, PNG, or WebP receipt image under 6MB.',
        },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    if (!ai) {
      return NextResponse.json(
        {
          error:
            'Automatic receipt scanning is currently unavailable. Please enter the product name and price manually below.',
          code: 'OCR_UNAVAILABLE',
        },
        { status: 503 }
      );
    }

    const { imageBase64, mimeType } = parsed.data;
    const cleanedBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '').trim();

    const interaction = await ai.interactions.create({
      model: GEMINI_RECEIPT_MODEL,
      system_instruction:
        'You are a precision receipt OCR and column-alignment extractor specialized in Indian (₹ / Rs. / INR) and international retail/restaurant receipts, including blurry, tilted, rotated, low-light, shadowed, and folded phone photos. Copy exact printed product names faithfully without inventing, replacing, correcting away brand spelling, or combining items. Never map a value from one row into another row. Never guess missing or unreadable values; flag uncertainty instead.',
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: cleanedBase64,
        },
        {
          type: 'text',
          text: `Read this receipt image carefully (compensate for tilt, rotation, fold lines, glare, shadows, or low light). Align columns horizontally row-by-row so each product's name, quantity, unit price, and line total come strictly from that SAME item row (including 2-line Indian receipts where the item name is on line 1 and qty/rate/amount is on line 2).

Return JSON with:
1. "items": one entry per purchased item, kept strictly separate:
   - productName: Copy the EXACT printed product name as shown on the receipt. Do NOT invent, paraphrase, merge, or replace words. Keep printed pack/weight/volume descriptions that are part of the item (such as "500g", "1kg", "2L", "250ml"). EXCLUDE serial numbers ("1.", "02)", "#3", "S.No"), barcodes/HSN/SKU codes, purchase-count markers ("2x", "Qty 2", "2 pcs", "3 nos"), currency symbols, tax tags, and prices.
   - quantity: Integer purchased count (>= 1). Recognize formats like "1x50", "2x100", "Qty 3", "3 pcs", "2 nos". IMPORTANT: for weight/volume labels like "500g", "1kg", "2L" priced as one pack/item OR priced by rate (e.g. "Tomatoes 500g @ 60/kg = 30.00"), set quantity = 1 and price = the actual cost paid for that pack/weight (30.00).
   - price: The UNIT price (rate per 1 purchased count) as a positive number. Never confuse unit price with line total, discount, tax, or grand total. If receipt shows "2 x 45 = 90" or "2x100 = 200", price is 45 (or 100) and lineTotal is 90 (or 200). If only line total is visible for qty 2, divide lineTotal / qty and set uncertain = true with a brief reason if ambiguous. Set price = 0 if unreadable (do NOT guess).
   - lineTotal: The printed total amount for that single item row (0 if no separate line total is printed).
   - uncertain: true if the item name, quantity, unit price, or row alignment is blurry, folded, faded, partially hidden, or mathematically uncertain; otherwise false.
   - uncertaintyReason: Short plain-English reason when uncertain is true (empty string when false).

2. "summary": Printed bill summary numbers from the bottom of the receipt (use 0 when a field is NOT printed — NEVER guess):
   - subtotal: Sub-total / gross item total BEFORE tax and discount (or taxable value if that is the item sum).
   - discount: Total discount / savings / promo deduction as a positive number.
   - tax: Sum of printed taxes (CGST + SGST + IGST + VAT + GST + Cess).
   - grandTotal: Final payable / net bill total / grand total.

3. "confidence": "high", "medium", or "low".

Rules:
- Read Indian currency symbols (₹, Rs., INR) and Indian/Western commas (e.g. 1,250.00) accurately.
- Do NOT put subtotal, CGST/SGST/GST/VAT, discount, round-off, delivery/packing fee, grand total, payment mode, UPI/cash tendered, change, header, address, phone, GSTIN, date, or bill number inside "items".
- Never merge two different items into one entry.
- If the image is not a receipt or is completely unreadable, return items: [], summary with all 0, and confidence: "low".`,
        },
      ],
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              description: 'List of individual purchased products on the receipt, kept separate.',
              items: {
                type: 'object',
                properties: {
                  productName: {
                    type: 'string',
                    description: 'Exact printed name of a single purchased product (keep 500g/1kg/2L; exclude serial numbers and count qty).',
                  },
                  price: {
                    type: 'number',
                    description: 'Unit price per single purchased count (0 if unreadable).',
                  },
                  quantity: {
                    type: 'integer',
                    description: 'Integer purchased count (>= 1).',
                  },
                  lineTotal: {
                    type: 'number',
                    description: 'Printed line total for this row (0 if not separately printed).',
                  },
                  uncertain: {
                    type: 'boolean',
                    description: 'True if any value in this row is blurry, folded, ambiguous, or missing.',
                  },
                  uncertaintyReason: {
                    type: 'string',
                    description: 'Short reason why this row is uncertain, or empty string.',
                  },
                },
                required: ['productName', 'price', 'quantity', 'lineTotal', 'uncertain', 'uncertaintyReason'],
              },
            },
            summary: {
              type: 'object',
              description: 'Printed receipt summary numbers (0 if not printed).',
              properties: {
                subtotal: { type: 'number' },
                discount: { type: 'number' },
                tax: { type: 'number' },
                grandTotal: { type: 'number' },
              },
              required: ['subtotal', 'discount', 'tax', 'grandTotal'],
            },
            confidence: {
              type: 'string',
              description: 'Extraction confidence: high, medium, or low.',
            },
          },
          required: ['items', 'summary', 'confidence'],
        },
      },
      store: false,
    });

    const rawText = sanitizeJsonText(
      extractInteractionText(
        interaction as {
          output_text?: string | null;
          outputs?: Array<{ type?: string; text?: string }>;
        }
      )
    );
    if (!rawText) {
      return NextResponse.json(
        {
          error:
            'Could not read the receipt text. Please enter the product name and price manually below.',
        },
        { status: 422 }
      );
    }

    let data: {
      items?: Array<{
        productName?: unknown;
        price?: unknown;
        quantity?: unknown;
        lineTotal?: unknown;
        uncertain?: unknown;
        uncertaintyReason?: unknown;
      }>;
      summary?: {
        subtotal?: unknown;
        discount?: unknown;
        tax?: unknown;
        grandTotal?: unknown;
      };
      confidence?: unknown;
    };
    try {
      data = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          error:
            'Could not parse items from this receipt image. Please try a clearer photo or enter them manually.',
        },
        { status: 422 }
      );
    }

    const toNullablePositive = (val: unknown): number | null => {
      const n = parseReceiptPrice(val);
      return n > 0 ? n : null;
    };

    const summary: ReceiptSummaryTotals = {
      subtotal: toNullablePositive(data.summary?.subtotal),
      discount: toNullablePositive(data.summary?.discount),
      tax: toNullablePositive(data.summary?.tax),
      grandTotal: toNullablePositive(data.summary?.grandTotal),
    };

    const rawItems = Array.isArray(data.items) ? data.items : [];
    const mappedItems: ScannedReceiptItem[] = rawItems
      .slice(0, 60)
      .map((entry) => {
        const productName = cleanScannedProductName(String(entry?.productName || ''));
        const price = parseReceiptPrice(entry?.price) || parseNumericPrice(entry?.price);
        const parsedQty = Math.floor(Number(entry?.quantity));
        const quantity =
          Number.isFinite(parsedQty) && parsedQty >= 1
            ? Math.min(9999, parsedQty)
            : 1;
        const parsedLineTotal = parseReceiptPrice(entry?.lineTotal);
        const uncertain = Boolean(entry?.uncertain);
        const uncertaintyReason =
          typeof entry?.uncertaintyReason === 'string' && entry.uncertaintyReason.trim()
            ? entry.uncertaintyReason.trim().slice(0, 140)
            : undefined;
        return {
          productName,
          price,
          quantity,
          ...(parsedLineTotal > 0 ? { lineTotal: parsedLineTotal } : {}),
          ...(uncertain ? { uncertain: true, uncertaintyReason } : {}),
        };
      })
      .filter(
        (item) =>
          item.productName.length > 0 ||
          item.price > 0 ||
          (item.lineTotal !== undefined && item.lineTotal > 0)
      );

    const { items, validation } = validateReceiptExtraction(mappedItems, summary);

    // Keep raw printed lineTotal (undefined when absent) so the UI distinguishes printed vs computed totals
    const responseItems = items.map((item, idx) => ({
      ...item,
      lineTotal: mappedItems[idx]?.lineTotal,
    }));

    const confidence =
      data.confidence === 'high' ||
      data.confidence === 'medium' ||
      data.confidence === 'low'
        ? data.confidence
        : 'medium';

    return NextResponse.json({
      items: responseItems,
      confidence,
      summary,
      validation,
    });
  } catch (err: unknown) {
    console.error('Receipt scan API error:', err);
    const status = (err as { status?: number })?.status;
    if (status === 429) {
      return NextResponse.json(
        {
          error:
            'Receipt scanner is temporarily busy (rate limit). Please enter the product name and price manually or try again shortly.',
        },
        { status: 429 }
      );
    }
    if (status === 400 || status === 403) {
      return NextResponse.json(
        {
          error:
            'Automatic receipt scanning could not verify the API configuration. Please check your Gemini API key in Settings > Secrets, or enter details manually.',
        },
        { status: 502 }
      );
    }
    return NextResponse.json(
      {
        error:
          'Receipt scanning failed. Please enter the product name and price manually below.',
      },
      { status: 502 }
    );
  }
}
