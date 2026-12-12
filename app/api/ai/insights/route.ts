import { Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { GEMINI_FAST_MODEL, getGeminiClient } from '@/lib/gemini-server';

const InsightsRequestSchema = z.object({
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).default('INR'),
  monthlyIncome: z.number().min(0),
  monthlyBudget: z.number().min(0),
  totalExpenses: z.number().min(0),
  prevMonthExpenses: z.number().min(0),
  weekdayAvg: z.number().min(0),
  weekendAvg: z.number().min(0),
  daysRemaining: z.number().min(0).max(31),
  categoryBreakdown: z
    .array(
      z.object({
        category: z.string().max(60),
        amount: z.number().min(0),
        budget: z.number().min(0).optional(),
        prevAmount: z.number().min(0).optional(),
        count: z.number().int().min(0),
      })
    )
    .max(20),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = InsightsRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid spending summary payload.' },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    if (!ai) {
      return NextResponse.json(
        {
          error:
            'AI service is not configured on this server. Switch to Rule-Based Analysis for offline insights.',
          code: 'GEMINI_UNAVAILABLE',
        },
        { status: 503 }
      );
    }

    const data = parsed.data;
    const prompt = `Analyze this college student's real monthly spending data and return 3 to 5 concise, practical, non-judgmental money-saving insights.
Use the currency code ${data.currency} (use ₹ for INR, $ for USD, € for EUR, £ for GBP).
Ground every observation strictly in the numbers below — do not invent transactions or categories that are not present.

Financial Snapshot:
- Monthly Income / Pocket Money: ${data.monthlyIncome}
- Monthly Budget Limit: ${data.monthlyBudget}
- Spent This Month: ${data.totalExpenses}
- Spent Last Month: ${data.prevMonthExpenses}
- Average Weekday Spend: ${data.weekdayAvg}
- Average Weekend Spend: ${data.weekendAvg}
- Days Remaining in Month: ${data.daysRemaining}
- Category Breakdown: ${JSON.stringify(data.categoryBreakdown)}`;

    const response = await ai.models.generateContent({
      model: GEMINI_FAST_MODEL,
      contents: prompt,
      config: {
        systemInstruction:
          'You are a practical personal finance coach for college students. Keep tips concrete, realistic for student life (campus meals, transit, subscriptions, impulse shopping), and quantitatively grounded in the provided figures.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: 'A 1-2 sentence executive summary of current spending health.',
            },
            savingsOpportunityAmount: {
              type: Type.NUMBER,
              description:
                'Realistic estimated amount the student can save this month by following the suggestions.',
            },
            insights: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  observation: { type: Type.STRING },
                  action: { type: Type.STRING },
                  impact: {
                    type: Type.STRING,
                    description: 'One of: high, medium, low',
                  },
                  category: { type: Type.STRING },
                },
                required: ['title', 'observation', 'action', 'impact'],
              },
            },
          },
          required: ['summary', 'savingsOpportunityAmount', 'insights'],
        },
      },
    });

    const rawText = (response.text || '').trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'Empty response from AI insights engine.' },
        { status: 502 }
      );
    }

    const result = JSON.parse(rawText);
    const normalizedInsights = Array.isArray(result.insights)
      ? result.insights.slice(0, 5).map((item: Record<string, unknown>) => ({
          title: String(item.title || 'Spending observation'),
          observation: String(item.observation || ''),
          action: String(item.action || ''),
          impact:
            item.impact === 'high' || item.impact === 'medium' || item.impact === 'low'
              ? item.impact
              : 'medium',
          category: item.category ? String(item.category) : undefined,
        }))
      : [];

    return NextResponse.json({
      source: 'gemini',
      generatedAt: new Date().toISOString(),
      summary: String(result.summary || ''),
      savingsOpportunityAmount: Math.max(
        0,
        Number(result.savingsOpportunityAmount) || 0
      ),
      insights: normalizedInsights,
    });
  } catch (err) {
    console.error('AI Insights API error:', err);
    return NextResponse.json(
      {
        error:
          'Unable to reach AI insights right now. You can use the Rule-Based Analysis mode instead.',
      },
      { status: 502 }
    );
  }
}
