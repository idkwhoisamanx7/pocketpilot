import {
  computeMonthlySummary,
  formatCurrency,
  getCategoryMeta,
  parseLocalDate,
} from './finance-engine';
import {
  type CategoryBudget,
  type CurrencyCode,
  type SavingsGoal,
  type Transaction,
  type UserProfile,
} from './types';

export interface ExportReportPayload {
  profile: UserProfile;
  transactions: Transaction[];
  budgets: CategoryBudget[];
  goals: SavingsGoal[];
}

interface BudgetRow {
  category: string;
  periodLabel: string;
  color: string;
  budgetAmount: number;
  spentAmount: number;
  pct: number;
}

const FONT_STACK =
  'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const PAGE_W = 794; // Logical A4 width
const PAGE_H = 1123; // Logical A4 height
const MARGIN = 44;
const CONTENT_W = PAGE_W - MARGIN * 2;
const PDF_SCALE = 1.6; // ~1270 x 1797 px per A4 page — crisp & lightweight
const PNG_SCALE = 2; // 1588px wide crisp PNG
const MAX_PNG_CANVAS_HEIGHT = 15000; // Safe across iOS Safari / Android Chrome / Desktop

const COLORS = {
  pageBg: '#FFFFFF',
  headerBg: '#0F172A',
  headerAccent: '#14B8A6',
  headerSub: '#CBD5E1',
  cardBg: '#F8FAFC',
  cardBorder: '#E2E8F0',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  rowAlt: '#F8FAFC',
  divider: '#E2E8F0',
  teal: '#0D9488',
  emerald: '#059669',
  rose: '#E11D48',
  amber: '#D97706',
  sky: '#0284C7',
  trackBg: '#E2E8F0',
};

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const safe = String(text || '');
  if (ctx.measureText(safe).width <= maxWidth) return safe;
  let end = safe.length;
  while (end > 0 && ctx.measureText(safe.slice(0, end) + '…').width > maxWidth) {
    end -= 1;
  }
  return end > 0 ? safe.slice(0, end).trimEnd() + '…' : '';
}

function formatDisplayDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '—';
  const d = parseLocalDate(iso.slice(0, 10));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatMonthPeriod(year: number, month1To12: number): string {
  const d = new Date(year, Math.max(0, month1To12 - 1), 1);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function buildSortedTransactions(transactions: Transaction[]): Transaction[] {
  return [...transactions].sort((a, b) => {
    const dCmp = (b.transaction_date || '').localeCompare(a.transaction_date || '');
    if (dCmp !== 0) return dCmp;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });
}

function buildBudgetRows(
  budgets: CategoryBudget[],
  transactions: Transaction[]
): BudgetRow[] {
  const sorted = [...budgets].sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    if (b.month !== a.month) return b.month - a.month;
    return a.category.localeCompare(b.category);
  });

  return sorted.map((b) => {
    const prefix = `${b.year}-${String(b.month).padStart(2, '0')}`;
    const spent = transactions
      .filter(
        (t) =>
          t.type === 'expense' &&
          t.category === b.category &&
          (t.transaction_date || '').startsWith(prefix)
      )
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const budgetAmount = Number(b.budget_amount) || 0;
    const pct = budgetAmount > 0 ? Math.round((spent / budgetAmount) * 100) : 0;
    return {
      category: b.category,
      periodLabel: formatMonthPeriod(b.year, b.month),
      color: getCategoryMeta(b.category).color,
      budgetAmount,
      spentAmount: spent,
      pct,
    };
  });
}

function sanitizeFileSegment(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'pocketpilot'
  );
}

function getExportFilename(profile: UserProfile, ext: 'pdf' | 'png'): string {
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const slug = sanitizeFileSegment(profile.full_name || 'user');
  return `pocketpilot-${slug}-report-${stamp}.${ext}`;
}

function drawBrandHeader(
  ctx: CanvasRenderingContext2D,
  profile: UserProfile,
  generatedLabel: string
): number {
  const headerH = 122;
  ctx.fillStyle = COLORS.headerBg;
  ctx.fillRect(0, 0, PAGE_W, headerH);

  ctx.fillStyle = COLORS.headerAccent;
  ctx.fillRect(0, 0, PAGE_W, 5);

  const grad = ctx.createRadialGradient(
    PAGE_W - 70,
    24,
    10,
    PAGE_W - 70,
    24,
    180
  );
  grad.addColorStop(0, 'rgba(20, 184, 166, 0.24)');
  grad.addColorStop(1, 'rgba(20, 184, 166, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(PAGE_W - 260, 0, 260, headerH);

  drawRoundRect(ctx, MARGIN, 30, 34, 34, 9);
  ctx.fillStyle = COLORS.headerAccent;
  ctx.fill();
  ctx.fillStyle = COLORS.headerBg;
  ctx.font = `800 17px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('P', MARGIN + 17, 48);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 22px ${FONT_STACK}`;
  ctx.fillText('PocketPilot', MARGIN + 46, 48);

  ctx.fillStyle = COLORS.headerAccent;
  ctx.font = `600 11px ${FONT_STACK}`;
  ctx.fillText('FINANCIAL & BUDGET EXPORT REPORT', MARGIN + 46, 64);

  ctx.fillStyle = COLORS.headerSub;
  ctx.font = `600 12px ${FONT_STACK}`;
  ctx.fillText(
    truncateText(
      ctx,
      `${profile.full_name}  ·  ${profile.email}`,
      CONTENT_W * 0.65
    ),
    MARGIN,
    98
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `600 12px ${FONT_STACK}`;
  ctx.fillText('Generated', PAGE_W - MARGIN, 46);
  ctx.fillStyle = COLORS.headerSub;
  ctx.font = `500 11px ${FONT_STACK}`;
  ctx.fillText(generatedLabel, PAGE_W - MARGIN, 64);
  ctx.fillStyle = COLORS.headerAccent;
  ctx.font = `600 11px ${FONT_STACK}`;
  ctx.fillText(`Currency: ${profile.currency}`, PAGE_W - MARGIN, 98);
  ctx.textAlign = 'left';

  return headerH + 22;
}

function drawContinuationHeader(
  ctx: CanvasRenderingContext2D,
  profile: UserProfile,
  sectionTitle: string
): number {
  ctx.fillStyle = COLORS.headerBg;
  ctx.fillRect(0, 0, PAGE_W, 56);
  ctx.fillStyle = COLORS.headerAccent;
  ctx.fillRect(0, 0, PAGE_W, 4);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 14px ${FONT_STACK}`;
  ctx.fillText('PocketPilot', MARGIN, 34);

  ctx.fillStyle = COLORS.headerAccent;
  ctx.font = `600 12px ${FONT_STACK}`;
  ctx.fillText(`·  ${sectionTitle}`, MARGIN + 84, 34);

  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.headerSub;
  ctx.font = `500 11px ${FONT_STACK}`;
  ctx.fillText(profile.full_name, PAGE_W - MARGIN, 34);
  ctx.textAlign = 'left';

  return 78;
}

function drawSectionHeading(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string | null,
  y: number
): number {
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(MARGIN, y + 2, 4, 16);

  ctx.fillStyle = COLORS.textPrimary;
  ctx.font = `700 15px ${FONT_STACK}`;
  ctx.fillText(title, MARGIN + 12, y + 15);

  if (subtitle) {
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = `500 11px ${FONT_STACK}`;
    ctx.fillText(subtitle, PAGE_W - MARGIN, y + 14);
    ctx.textAlign = 'left';
  }

  return y + 28;
}

function drawSummarySection(
  ctx: CanvasRenderingContext2D,
  payload: ExportReportPayload,
  sortedTx: Transaction[],
  yStart: number
): number {
  const { profile } = payload;
  const cur: CurrencyCode = profile.currency || 'INR';
  const summary = computeMonthlySummary(sortedTx, profile);
  const allTimeIncome = sortedTx
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const allTimeExpenses = sortedTx
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const monthLabel = new Date().toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  let y = drawSectionHeading(ctx, 'Financial Snapshot', monthLabel, yStart);

  const gap = 12;
  const cardW = (CONTENT_W - gap * 3) / 4;
  const cardH = 74;

  const cards = [
    {
      label: 'Pocket Money',
      value: formatCurrency(summary.totalIncome, cur),
      sub: `Default: ${formatCurrency(profile.monthly_income || 0, cur)}`,
      accent: COLORS.teal,
    },
    {
      label: 'Spent This Month',
      value: formatCurrency(summary.totalExpenses, cur),
      sub:
        profile.monthly_budget > 0
          ? `${summary.budgetUtilizationPct}% of limit`
          : 'No monthly cap set',
      accent: COLORS.rose,
    },
    {
      label: 'Monthly Remaining',
      value: formatCurrency(summary.remainingBalance, cur),
      sub: `Savings rate: ${summary.savingsRate}%`,
      accent: summary.remainingBalance >= 0 ? COLORS.emerald : COLORS.rose,
    },
    {
      label: 'Savings Target',
      value: formatCurrency(profile.savings_target || 0, cur),
      sub:
        profile.monthly_budget > 0
          ? `Cap: ${formatCurrency(profile.monthly_budget, cur)}`
          : 'No limit set',
      accent: COLORS.sky,
    },
  ];

  cards.forEach((card, idx) => {
    const cx = MARGIN + idx * (cardW + gap);
    drawRoundRect(ctx, cx, y, cardW, cardH, 10);
    ctx.fillStyle = COLORS.cardBg;
    ctx.fill();
    ctx.strokeStyle = COLORS.cardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    drawRoundRect(ctx, cx + 12, y + 10, 22, 3, 2);
    ctx.fillStyle = card.accent;
    ctx.fill();

    ctx.fillStyle = COLORS.textMuted;
    ctx.font = `600 10px ${FONT_STACK}`;
    ctx.fillText(card.label.toUpperCase(), cx + 12, y + 28);

    ctx.fillStyle = COLORS.textPrimary;
    ctx.font = `800 17px ${FONT_STACK}`;
    ctx.fillText(truncateText(ctx, card.value, cardW - 24), cx + 12, y + 49);

    ctx.fillStyle = COLORS.textSecondary;
    ctx.font = `500 10px ${FONT_STACK}`;
    ctx.fillText(truncateText(ctx, card.sub, cardW - 24), cx + 12, y + 64);
  });

  y += cardH + 12;

  drawRoundRect(ctx, MARGIN, y, CONTENT_W, 42, 8);
  ctx.fillStyle = '#F1F5F9';
  ctx.fill();

  const barItems = [
    { label: 'Total Records', val: String(sortedTx.length) },
    { label: 'All-Time Income', val: formatCurrency(allTimeIncome, cur) },
    { label: 'All-Time Expenses', val: formatCurrency(allTimeExpenses, cur) },
    {
      label: 'Net Recorded Flow',
      val: formatCurrency(allTimeIncome - allTimeExpenses, cur),
    },
  ];
  const segW = CONTENT_W / barItems.length;
  barItems.forEach((item, i) => {
    const bx = MARGIN + i * segW + 14;
    if (i > 0) {
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(MARGIN + i * segW, y + 10, 1, 22);
    }
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = `600 9.5px ${FONT_STACK}`;
    ctx.fillText(item.label.toUpperCase(), bx, y + 17);
    ctx.fillStyle = COLORS.textPrimary;
    ctx.font = `700 12px ${FONT_STACK}`;
    ctx.fillText(truncateText(ctx, item.val, segW - 22), bx, y + 33);
  });

  return y + 60;
}

function drawOverallBudgetBar(
  ctx: CanvasRenderingContext2D,
  profile: UserProfile,
  budgetRows: BudgetRow[],
  transactions: Transaction[],
  yStart: number
): number {
  const cur: CurrencyCode = profile.currency || 'INR';
  const summary = computeMonthlySummary(transactions, profile);

  drawRoundRect(ctx, MARGIN, yStart, CONTENT_W, 48, 9);
  ctx.fillStyle = COLORS.cardBg;
  ctx.fill();
  ctx.strokeStyle = COLORS.cardBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  const limit = profile.monthly_budget || 0;
  const pct = limit > 0 ? Math.min(100, summary.budgetUtilizationPct) : 0;
  const over = limit > 0 && summary.budgetUtilizationPct > 100;

  ctx.fillStyle = COLORS.textPrimary;
  ctx.font = `700 11.5px ${FONT_STACK}`;
  ctx.fillText('Monthly Overall Spending Limit', MARGIN + 14, yStart + 20);

  ctx.textAlign = 'right';
  ctx.fillStyle = over ? COLORS.rose : COLORS.textSecondary;
  ctx.font = `700 11.5px ${FONT_STACK}`;
  ctx.fillText(
    limit > 0
      ? `${formatCurrency(summary.totalExpenses, cur)} / ${formatCurrency(limit, cur)} (${summary.budgetUtilizationPct}%)`
      : `${formatCurrency(summary.totalExpenses, cur)} spent · No overall limit set`,
    PAGE_W - MARGIN - 14,
    yStart + 20
  );
  ctx.textAlign = 'left';

  const trackX = MARGIN + 14;
  const trackW = CONTENT_W - 28;
  drawRoundRect(ctx, trackX, yStart + 29, trackW, 8, 4);
  ctx.fillStyle = COLORS.trackBg;
  ctx.fill();

  if (limit > 0 && pct > 0) {
    drawRoundRect(ctx, trackX, yStart + 29, Math.max(8, (trackW * pct) / 100), 8, 4);
    ctx.fillStyle = over
      ? COLORS.rose
      : pct >= 85
        ? COLORS.amber
        : COLORS.headerAccent;
    ctx.fill();
  }

  return yStart + (budgetRows.length > 0 ? 58 : 66);
}

function drawBudgetTableHeader(
  ctx: CanvasRenderingContext2D,
  y: number
): number {
  ctx.fillStyle = '#EEF2F6';
  drawRoundRect(ctx, MARGIN, y, CONTENT_W, 24, 5);
  ctx.fill();

  ctx.fillStyle = COLORS.textSecondary;
  ctx.font = `700 9.5px ${FONT_STACK}`;
  ctx.fillText('CATEGORY', MARGIN + 12, y + 15);
  ctx.fillText('PERIOD', MARGIN + 195, y + 15);
  ctx.fillText('SPENT / LIMIT', MARGIN + 295, y + 15);
  ctx.fillText('UTILIZATION', MARGIN + 495, y + 15);
  ctx.textAlign = 'right';
  ctx.fillText('USAGE', PAGE_W - MARGIN - 12, y + 15);
  ctx.textAlign = 'left';

  return y + 26;
}

function drawBudgetRow(
  ctx: CanvasRenderingContext2D,
  row: BudgetRow,
  currency: CurrencyCode,
  index: number,
  y: number
): number {
  const rowH = 30;
  if (index % 2 === 1) {
    ctx.fillStyle = COLORS.rowAlt;
    ctx.fillRect(MARGIN, y, CONTENT_W, rowH);
  }

  ctx.beginPath();
  ctx.arc(MARGIN + 16, y + rowH / 2, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = row.color;
  ctx.fill();

  ctx.fillStyle = COLORS.textPrimary;
  ctx.font = `600 11px ${FONT_STACK}`;
  ctx.fillText(truncateText(ctx, row.category, 160), MARGIN + 28, y + 19);

  ctx.fillStyle = COLORS.textMuted;
  ctx.font = `500 10.5px ${FONT_STACK}`;
  ctx.fillText(row.periodLabel, MARGIN + 195, y + 19);

  ctx.fillStyle = COLORS.textSecondary;
  ctx.font = `600 10.5px ${FONT_STACK}`;
  ctx.fillText(
    truncateText(
      ctx,
      `${formatCurrency(row.spentAmount, currency)} / ${formatCurrency(row.budgetAmount, currency)}`,
      185
    ),
    MARGIN + 295,
    y + 19
  );

  const barX = MARGIN + 495;
  const barW = 140;
  drawRoundRect(ctx, barX, y + 11, barW, 8, 4);
  ctx.fillStyle = COLORS.trackBg;
  ctx.fill();

  if (row.pct > 0) {
    const fillW = Math.max(6, (barW * Math.min(100, row.pct)) / 100);
    drawRoundRect(ctx, barX, y + 11, fillW, 8, 4);
    ctx.fillStyle =
      row.pct > 100
        ? COLORS.rose
        : row.pct >= 85
          ? COLORS.amber
          : COLORS.headerAccent;
    ctx.fill();
  }

  ctx.textAlign = 'right';
  ctx.fillStyle =
    row.pct > 100
      ? COLORS.rose
      : row.pct >= 85
        ? COLORS.amber
        : COLORS.teal;
  ctx.font = `700 10.5px ${FONT_STACK}`;
  ctx.fillText(`${row.pct}%`, PAGE_W - MARGIN - 12, y + 19);
  ctx.textAlign = 'left';

  ctx.fillStyle = COLORS.divider;
  ctx.fillRect(MARGIN, y + rowH - 1, CONTENT_W, 1);

  return y + rowH;
}

function drawGoalRow(
  ctx: CanvasRenderingContext2D,
  goal: SavingsGoal,
  currency: CurrencyCode,
  y: number
): number {
  const rowH = 38;
  drawRoundRect(ctx, MARGIN, y, CONTENT_W, rowH - 6, 7);
  ctx.fillStyle = COLORS.cardBg;
  ctx.fill();
  ctx.strokeStyle = COLORS.cardBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  const target = Number(goal.target_amount) || 0;
  const current = Number(goal.current_amount) || 0;
  const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;

  ctx.fillStyle = COLORS.textPrimary;
  ctx.font = `600 11px ${FONT_STACK}`;
  ctx.fillText(truncateText(ctx, goal.title, 220), MARGIN + 12, y + 20);

  ctx.fillStyle = COLORS.textMuted;
  ctx.font = `500 10px ${FONT_STACK}`;
  ctx.fillText(
    goal.target_date ? `Due ${formatDisplayDate(goal.target_date)}` : 'Flexible date',
    MARGIN + 245,
    y + 20
  );

  const barX = MARGIN + 375;
  const barW = 140;
  drawRoundRect(ctx, barX, y + 12, barW, 8, 4);
  ctx.fillStyle = COLORS.trackBg;
  ctx.fill();
  if (pct > 0) {
    drawRoundRect(ctx, barX, y + 12, Math.max(6, (barW * pct) / 100), 8, 4);
    ctx.fillStyle = COLORS.emerald;
    ctx.fill();
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.textSecondary;
  ctx.font = `600 10.5px ${FONT_STACK}`;
  ctx.fillText(
    `${formatCurrency(current, currency)} / ${formatCurrency(target, currency)} (${pct}%)`,
    PAGE_W - MARGIN - 12,
    y + 20
  );
  ctx.textAlign = 'left';

  return y + rowH;
}

const TX_COLS = {
  date: MARGIN + 8,
  title: MARGIN + 92,
  category: MARGIN + 322,
  method: MARGIN + 462,
  type: MARGIN + 556,
  amount: PAGE_W - MARGIN - 8,
};

function drawTxTableHeader(ctx: CanvasRenderingContext2D, y: number): number {
  ctx.fillStyle = COLORS.headerBg;
  drawRoundRect(ctx, MARGIN, y, CONTENT_W, 26, 6);
  ctx.fill();

  ctx.fillStyle = '#E2E8F0';
  ctx.font = `700 9.5px ${FONT_STACK}`;
  ctx.fillText('DATE', TX_COLS.date, y + 16);
  ctx.fillText('ITEM / DESCRIPTION', TX_COLS.title, y + 16);
  ctx.fillText('CATEGORY', TX_COLS.category, y + 16);
  ctx.fillText('METHOD', TX_COLS.method, y + 16);
  ctx.fillText('TYPE', TX_COLS.type, y + 16);
  ctx.textAlign = 'right';
  ctx.fillText('AMOUNT', TX_COLS.amount, y + 16);
  ctx.textAlign = 'left';

  return y + 28;
}

function getTxRowHeight(tx: Transaction): number {
  const hasDetail =
    (tx.quantity && tx.quantity > 1) || Boolean(tx.description?.trim());
  return hasDetail ? 36 : 26;
}

function drawTxRow(
  ctx: CanvasRenderingContext2D,
  tx: Transaction,
  currency: CurrencyCode,
  index: number,
  y: number
): number {
  const rowH = getTxRowHeight(tx);
  const isIncome = tx.type === 'income';
  const hasDetail =
    (tx.quantity && tx.quantity > 1) || Boolean(tx.description?.trim());

  if (index % 2 === 1) {
    ctx.fillStyle = COLORS.rowAlt;
    ctx.fillRect(MARGIN, y, CONTENT_W, rowH);
  }

  const baseTextY = hasDetail ? y + 15 : y + 17;

  ctx.fillStyle = COLORS.textMuted;
  ctx.font = `500 10px ${FONT_STACK}`;
  ctx.fillText(formatDisplayDate(tx.transaction_date), TX_COLS.date, baseTextY);

  ctx.fillStyle = COLORS.textPrimary;
  ctx.font = `600 10.5px ${FONT_STACK}`;
  const titleLabel =
    tx.quantity && tx.quantity > 1 ? `${tx.title} (×${tx.quantity})` : tx.title;
  ctx.fillText(truncateText(ctx, titleLabel, 218), TX_COLS.title, baseTextY);

  if (hasDetail) {
    const parts: string[] = [];
    if (tx.quantity && tx.quantity > 1) {
      const unit = tx.unit_price ?? tx.amount / tx.quantity;
      parts.push(`${tx.quantity} × ${formatCurrency(unit, currency)}`);
    }
    if (tx.description?.trim()) {
      parts.push(tx.description.trim());
    }
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = `400 9.5px ${FONT_STACK}`;
    ctx.fillText(
      truncateText(ctx, parts.join(' · '), 218),
      TX_COLS.title,
      y + 28
    );
  }

  ctx.fillStyle = COLORS.textSecondary;
  ctx.font = `500 10px ${FONT_STACK}`;
  ctx.fillText(truncateText(ctx, tx.category, 130), TX_COLS.category, baseTextY);

  ctx.fillStyle = COLORS.textMuted;
  ctx.font = `500 10px ${FONT_STACK}`;
  ctx.fillText(
    truncateText(ctx, tx.payment_method || '—', 84),
    TX_COLS.method,
    baseTextY
  );

  ctx.fillStyle = isIncome ? COLORS.emerald : COLORS.textSecondary;
  ctx.font = `700 9.5px ${FONT_STACK}`;
  ctx.fillText(isIncome ? 'INCOME' : 'EXPENSE', TX_COLS.type, baseTextY);

  ctx.textAlign = 'right';
  ctx.fillStyle = isIncome ? COLORS.emerald : COLORS.textPrimary;
  ctx.font = `700 10.5px ${FONT_STACK}`;
  const sign = isIncome ? '+' : '-';
  ctx.fillText(
    `${sign}${formatCurrency(Math.abs(Number(tx.amount) || 0), currency)}`,
    TX_COLS.amount,
    baseTextY
  );
  ctx.textAlign = 'left';

  ctx.fillStyle = COLORS.divider;
  ctx.fillRect(MARGIN, y + rowH - 1, CONTENT_W, 1);

  return y + rowH;
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  pageHeight: number,
  textLeft: string,
  textRight: string
) {
  ctx.fillStyle = COLORS.divider;
  ctx.fillRect(MARGIN, pageHeight - 36, CONTENT_W, 1);

  ctx.fillStyle = COLORS.textMuted;
  ctx.font = `500 9.5px ${FONT_STACK}`;
  ctx.fillText(textLeft, MARGIN, pageHeight - 19);

  ctx.textAlign = 'right';
  ctx.fillText(textRight, PAGE_W - MARGIN, pageHeight - 19);
  ctx.textAlign = 'left';
}

function createScaledCanvas(width: number, height: number, scale: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas rendering context.');
  }
  ctx.scale(scale, scale);
  ctx.fillStyle = COLORS.pageBg;
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx };
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Minimal, standards-compliant PDF 1.4 writer wrapping crisp JPEG page images.
 * Using rendered pages guarantees exact currency symbol rendering (₹, €, £, $)
 * and clean layout without external font embedding or heavy dependencies.
 */
function buildPdfFromJpegPages(
  pages: Array<{ bytes: Uint8Array; width: number; height: number }>
): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let byteOffset = 0;

  const pushBytes = (arr: Uint8Array) => {
    chunks.push(arr);
    byteOffset += arr.length;
  };
  const pushText = (str: string) => {
    pushBytes(encoder.encode(str));
  };

  pushText('%PDF-1.4\n');
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const pageObjIds: number[] = [];
  const totalObjects = 2 + pages.length * 3;
  const offsets = new Array<number>(totalObjects + 1).fill(0);

  for (let i = 0; i < pages.length; i++) {
    pageObjIds.push(3 + i * 3 + 2);
  }

  offsets[1] = byteOffset;
  pushText('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets[2] = byteOffset;
  pushText(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`
  );

  const ptW = '595.28';
  const ptH = '841.89';

  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const imageObjId = 3 + i * 3;
    const contentObjId = imageObjId + 1;
    const pageObjId = imageObjId + 2;

    offsets[imageObjId] = byteOffset;
    pushText(
      `${imageObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`
    );
    pushBytes(p.bytes);
    pushText('\nendstream\nendobj\n');

    const streamStr = `q ${ptW} 0 0 ${ptH} 0 0 cm /Im0 Do Q`;
    const streamBytes = encoder.encode(streamStr);
    offsets[contentObjId] = byteOffset;
    pushText(
      `${contentObjId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`
    );
    pushBytes(streamBytes);
    pushText('\nendstream\nendobj\n');

    offsets[pageObjId] = byteOffset;
    pushText(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 ${imageObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );
  }

  const xrefStart = byteOffset;
  pushText(`xref\n0 ${totalObjects + 1}\n`);
  pushText('0000000000 65535 f \n');
  for (let i = 1; i <= totalObjects; i++) {
    pushText(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushText(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  );

  const merged = new Uint8Array(byteOffset);
  let pos = 0;
  for (const chunk of chunks) {
    merged.set(chunk, pos);
    pos += chunk.length;
  }

  return new Blob([merged], { type: 'application/pdf' });
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 15000);
}

async function waitForFonts() {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 600)),
      ]);
    } catch {
      // Ignore font loading errors and use system fallback
    }
  }
}

export async function exportReportAsPdf(
  payload: ExportReportPayload
): Promise<{ filename: string; pages: number; transactions: number }> {
  await waitForFonts();

  const { profile, goals } = payload;
  const cur: CurrencyCode = profile.currency || 'INR';
  const sortedTx = buildSortedTransactions(payload.transactions);
  const budgetRows = buildBudgetRows(payload.budgets, sortedTx);
  const generatedLabel = new Date().toLocaleString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const bottomLimit = PAGE_H - 52;

  const canvases: Array<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> = [];
  let page = createScaledCanvas(PAGE_W, PAGE_H, PDF_SCALE);
  canvases.push(page);

  const newPage = (continuationTitle: string) => {
    page = createScaledCanvas(PAGE_W, PAGE_H, PDF_SCALE);
    canvases.push(page);
    return drawContinuationHeader(page.ctx, profile, continuationTitle);
  };

  let y = drawBrandHeader(page.ctx, profile, generatedLabel);
  y = drawSummarySection(page.ctx, payload, sortedTx, y);

  y = drawSectionHeading(
    page.ctx,
    'Budget Breakdown',
    `${budgetRows.length} category budget${budgetRows.length === 1 ? '' : 's'}`,
    y
  );
  y = drawOverallBudgetBar(page.ctx, profile, budgetRows, sortedTx, y);

  if (budgetRows.length > 0) {
    if (y + 56 > bottomLimit) {
      y = newPage('Budget Breakdown');
    }
    y = drawBudgetTableHeader(page.ctx, y);
    budgetRows.forEach((row, idx) => {
      if (y + 32 > bottomLimit) {
        y = newPage('Budget Breakdown');
        y = drawBudgetTableHeader(page.ctx, y);
      }
      y = drawBudgetRow(page.ctx, row, cur, idx, y);
    });
    y += 22;
  } else {
    page.ctx.fillStyle = COLORS.textMuted;
    page.ctx.font = `500 11px ${FONT_STACK}`;
    page.ctx.fillText(
      'No category-specific budgets configured yet.',
      MARGIN,
      y + 4
    );
    y += 28;
  }

  if (goals.length > 0) {
    if (y + 72 > bottomLimit) {
      y = newPage('Savings Goals');
    }
    y = drawSectionHeading(
      page.ctx,
      'Savings Goals',
      `${goals.length} goal${goals.length === 1 ? '' : 's'}`,
      y
    );
    for (const goal of goals) {
      if (y + 40 > bottomLimit) {
        y = newPage('Savings Goals');
      }
      y = drawGoalRow(page.ctx, goal, cur, y);
    }
    y += 18;
  }

  if (y + 84 > bottomLimit) {
    y = newPage('Transaction History');
  }
  y = drawSectionHeading(
    page.ctx,
    'Complete Transaction History',
    `${sortedTx.length} record${sortedTx.length === 1 ? '' : 's'} · Newest first`,
    y
  );

  if (sortedTx.length === 0) {
    page.ctx.fillStyle = COLORS.textMuted;
    page.ctx.font = `500 11px ${FONT_STACK}`;
    page.ctx.fillText('No transactions recorded yet.', MARGIN, y + 8);
  } else {
    y = drawTxTableHeader(page.ctx, y);
    sortedTx.forEach((tx, idx) => {
      const rowH = getTxRowHeight(tx);
      if (y + rowH > bottomLimit) {
        y = newPage('Transaction History');
        y = drawTxTableHeader(page.ctx, y);
      }
      y = drawTxRow(page.ctx, tx, cur, idx, y);
    });
  }

  const totalPages = canvases.length;
  canvases.forEach((item, idx) => {
    drawFooter(
      item.ctx,
      PAGE_H,
      `PocketPilot · Personal Finance Report · ${generatedLabel}`,
      `Page ${idx + 1} of ${totalPages}`
    );
  });

  const jpegPages = canvases.map(({ canvas }) => ({
    bytes: dataUrlToBytes(canvas.toDataURL('image/jpeg', 0.9)),
    width: canvas.width,
    height: canvas.height,
  }));

  const pdfBlob = buildPdfFromJpegPages(jpegPages);
  const filename = getExportFilename(profile, 'pdf');
  triggerBlobDownload(pdfBlob, filename);

  return {
    filename,
    pages: totalPages,
    transactions: sortedTx.length,
  };
}

export async function exportReportAsPng(
  payload: ExportReportPayload
): Promise<{ filename: string; transactions: number; truncated: boolean }> {
  await waitForFonts();

  const { profile, goals } = payload;
  const cur: CurrencyCode = profile.currency || 'INR';
  const sortedTx = buildSortedTransactions(payload.transactions);
  const budgetRows = buildBudgetRows(payload.budgets, sortedTx);
  const generatedLabel = new Date().toLocaleString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  let estHeight = 144;
  estHeight += 28 + 74 + 12 + 42 + 18;
  estHeight += 28 + (budgetRows.length > 0 ? 58 + 26 + budgetRows.length * 30 + 22 : 66 + 28);
  if (goals.length > 0) {
    estHeight += 28 + goals.length * 38 + 18;
  }
  estHeight += 28 + (sortedTx.length === 0 ? 34 : 28);

  const maxLogicalHeight = Math.floor(MAX_PNG_CANVAS_HEIGHT / PNG_SCALE);
  const footerReserve = 66;
  const visibleTx: Transaction[] = [];
  let truncated = false;

  for (const tx of sortedTx) {
    const rh = getTxRowHeight(tx);
    if (estHeight + rh + footerReserve > maxLogicalHeight) {
      truncated = true;
      break;
    }
    visibleTx.push(tx);
    estHeight += rh;
  }

  if (truncated) {
    estHeight += 28;
  }

  const totalHeight = Math.max(520, estHeight + footerReserve);
  const { canvas, ctx } = createScaledCanvas(PAGE_W, totalHeight, PNG_SCALE);

  let y = drawBrandHeader(ctx, profile, generatedLabel);
  y = drawSummarySection(ctx, payload, sortedTx, y);

  y = drawSectionHeading(
    ctx,
    'Budget Breakdown',
    `${budgetRows.length} category budget${budgetRows.length === 1 ? '' : 's'}`,
    y
  );
  y = drawOverallBudgetBar(ctx, profile, budgetRows, sortedTx, y);

  if (budgetRows.length > 0) {
    y = drawBudgetTableHeader(ctx, y);
    budgetRows.forEach((row, idx) => {
      y = drawBudgetRow(ctx, row, cur, idx, y);
    });
    y += 22;
  } else {
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = `500 11px ${FONT_STACK}`;
    ctx.fillText('No category-specific budgets configured yet.', MARGIN, y + 4);
    y += 28;
  }

  if (goals.length > 0) {
    y = drawSectionHeading(
      ctx,
      'Savings Goals',
      `${goals.length} goal${goals.length === 1 ? '' : 's'}`,
      y
    );
    for (const goal of goals) {
      y = drawGoalRow(ctx, goal, cur, y);
    }
    y += 18;
  }

  y = drawSectionHeading(
    ctx,
    'Transaction History',
    truncated
      ? `Showing latest ${visibleTx.length} of ${sortedTx.length} records`
      : `${sortedTx.length} record${sortedTx.length === 1 ? '' : 's'} · Newest first`,
    y
  );

  if (visibleTx.length === 0) {
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = `500 11px ${FONT_STACK}`;
    ctx.fillText('No transactions recorded yet.', MARGIN, y + 8);
  } else {
    y = drawTxTableHeader(ctx, y);
    visibleTx.forEach((tx, idx) => {
      y = drawTxRow(ctx, tx, cur, idx, y);
    });
  }

  if (truncated) {
    ctx.fillStyle = COLORS.amber;
    ctx.font = `600 10.5px ${FONT_STACK}`;
    ctx.fillText(
      `Note: ${sortedTx.length - visibleTx.length} older transactions omitted to fit PNG image limits. Export as PDF for all records.`,
      MARGIN,
      y + 18
    );
  }

  drawFooter(
    ctx,
    totalHeight,
    `PocketPilot · Personal Finance Report · ${generatedLabel}`,
    `${sortedTx.length} Total Transactions · ${budgetRows.length} Budgets`
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Could not generate PNG image.'));
      },
      'image/png'
    );
  });

  const filename = getExportFilename(profile, 'png');
  triggerBlobDownload(blob, filename);

  return {
    filename,
    transactions: visibleTx.length,
    truncated,
  };
}
