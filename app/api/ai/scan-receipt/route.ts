import { Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { GEMINI_FAST_MODEL, getGeminiClient } from '@/lib/gemini-server';

const ALLOWED_CATEGORIES = [
  'Food and Drinks',
  'Transportation',
  'Education',
  'Shopping',
  'Entertainment',
  'Accommodation',
  'Mobile and Internet',
  'Health',
  'Other',
] as const;

const ReceiptScanSchema = z.object({
  imageBase64: z.string().min(32).max(8_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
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
            'Automatic receipt extraction is currently unavailable. Please enter the receipt details manually below.',
          code: 'OCR_UNAVAILABLE',
        },
        { status: 503 }
      );
    }

    const { imageBase64, mimeType } = parsed.data;

    const response = await ai.models.generateContent({
      model: GEMINI_FAST_MODEL,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: imageBase64,
            },
          },
          {
            text: `Extract the expense details from this receipt image.
Return JSON with:
- merchant: store or vendor name (short clean title suitable as an expense title)
- amount: final total paid as a positive number (0 if unreadable)
- date: purchase date in YYYY-MM-DD format (empty string if not visible)
- category: MUST be strictly one of: ${ALLOWED_CATEGORIES.join(', ')}
- notes: short 1-line summary of purchased items
- confidence: one of "high", "medium", "low"
If the image is not a receipt or unreadable, set amount to 0 and confidence to "low".`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            merchant: { type: Type.STRING },
            amount: { type: Type.NUMBER },
            date: { type: Type.STRING },
            category: { type: Type.STRING },
            notes: { type: Type.STRING },
            confidence: { type: Type.STRING },
          },
          required: ['merchant', 'amount', 'date', 'category', 'notes', 'confidence'],
        },
      },
    });

    const rawText = (response.text || '').trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'Could not read receipt text. Please fill in the fields manually.' },
        { status: 422 }
      );
    }

    const data = JSON.parse(rawText);
    const validCategory = ALLOWED_CATEGORIES.includes(data.category)
      ? data.category
      : 'Other';
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    const safeDate =
      typeof data.date === 'string' && dateRegex.test(data.date)
        ? data.date
        : '';

    return NextResponse.json({
      merchant: String(data.merchant || '').slice(0, 100),
      amount: Math.max(0, Number(data.amount) || 0),
      date: safeDate,
      category: validCategory,
      notes: String(data.notes || '').slice(0, 240),
      confidence:
        data.confidence === 'high' ||
        data.confidence === 'medium' ||
        data.confidence === 'low'
          ? data.confidence
          : 'medium',
    });
  } catch (err) {
    console.error('Receipt scan API error:', err);
    return NextResponse.json(
      {
        error:
          'Receipt scanning failed. You can still review and confirm the expense manually.',
      },
      { status: 502 }
    );
  }
}
