import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { GEMINI_RECEIPT_MODEL, getGeminiClient } from '@/lib/gemini-server';
import { cleanScannedProductName } from '@/lib/receipt-ocr';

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
        'You are a high-accuracy receipt OCR extractor. Always separate every purchased item into its own individual entry with ONLY the clean product name, its unit price, and its integer quantity. Never put serial numbers, barcodes, HSN/SKU codes, or quantities inside productName. Fix obvious OCR glitches and preserve accurate spelling. Never invent items not visible.',
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: cleanedBase64,
        },
        {
          type: 'text',
          text: `Carefully read this receipt image (handle tilted or shadowed phone photos accurately) and extract EVERY individual purchased item separately into the "items" array:
- productName: ONLY the clean, correctly spelled name of that single product (e.g. "Masala Dosa", "Cold Coffee", "Amul Milk"). STRICTLY EXCLUDE serial numbers (e.g. "1.", "02)", "#3", "S.No"), item codes/barcodes/HSN/SKU numbers, quantities (e.g. "2x", "Qty 2", "2 pcs", "3 nos"), currency symbols, tax tags, and prices. Never join multiple products together with commas, "+", "&", or "and".
- price: The unit price for ONE unit of that item as a positive number (e.g. if receipt shows "2 x 45 = 90", return price 45 and quantity 2; if only line total 90 is shown for qty 2, divide 90 / 2 = 45; if no quantity is shown, use the line price). Use 0 if unreadable.
- quantity: Positive integer quantity bought for that line item (default 1).

Rules:
- Skip subtotal, tax/GST/VAT summary, discount summary, rounding, grand total, total qty, cash tendered, payment mode, store header, address, phone, date, and change lines.
- Only include actual purchased products/items as separate entries in "items".
- Only if individual line items are completely unreadable on the receipt, return a single entry with the store/brand name and final total (quantity 1).
- Set confidence to "high", "medium", or "low".
- If the image is not a receipt or is completely unreadable, return items [] and confidence "low".`,
        },
      ],
      generation_config: {
        thinking_level: 'minimal',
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
                    description: 'Name of a single purchased product.',
                  },
                  price: {
                    type: 'number',
                    description: 'Unit price per single item as a positive number.',
                  },
                  quantity: {
                    type: 'integer',
                    description: 'Quantity bought for this item (default 1).',
                  },
                },
                required: ['productName', 'price', 'quantity'],
              },
            },
            confidence: {
              type: 'string',
              description: 'Extraction confidence: high, medium, or low.',
            },
          },
          required: ['items', 'confidence'],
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
      }>;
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

    const rawItems = Array.isArray(data.items) ? data.items : [];
    const items = rawItems
      .slice(0, 50)
      .map((entry) => {
        const productName = cleanScannedProductName(String(entry?.productName || ''));
        const price = parseNumericPrice(entry?.price);
        const parsedQty = Math.floor(Number(entry?.quantity));
        const quantity =
          Number.isFinite(parsedQty) && parsedQty >= 1
            ? Math.min(9999, parsedQty)
            : 1;
        return { productName, price, quantity };
      })
      .filter((item) => item.productName.length > 0 || item.price > 0);

    const confidence =
      data.confidence === 'high' ||
      data.confidence === 'medium' ||
      data.confidence === 'low'
        ? data.confidence
        : 'medium';

    return NextResponse.json({
      items,
      confidence,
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
