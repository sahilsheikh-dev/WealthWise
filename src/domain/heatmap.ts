import { monthKey } from './dates';
import { NON_EARNED_INCOME_CATEGORIES, type ISODate, type Transaction } from './types';

export type HeatmapMetric = 'all' | 'income' | 'invest' | 'expense';
export type HeatmapBucket = 0 | 1 | 2 | 3 | 4;

export type HeatmapDay = {
  date: ISODate;
  dayOfMonth: number;
  total: number;
  count: number;
  bucket: HeatmapBucket;
  transactions: Transaction[];
  incomeTotal: number;
  investmentTotal: number;
  expenseTotal: number;
};

export type HeatmapMonthBounds = {
  earliestMonth: string;
  latestMonth: string;
};

export type MonthlyHeatmapOptions = {
  month: string;
  metric: HeatmapMetric;
  excludeNonEarnedInflows?: boolean;
};

export type MonthlyHeatmap = {
  month: string;
  metric: HeatmapMetric;
  excludeNonEarnedInflows: boolean;
  monthTotal: number;
  maxDayTotal: number;
  activeDays: number;
  daysInMonth: number;
  firstWeekdayIndex: number;
  days: HeatmapDay[];
};

const NON_EARNED_SET = new Set<string>(NON_EARNED_INCOME_CATEGORIES);
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Maps a transaction to its single mutually-exclusive heatmap category.
 * Linked holding-entry transactions count only as Investment.
 */
export function transactionMetric(transaction: Transaction): Exclude<HeatmapMetric, 'all'> {
  if (transaction.source?.kind === 'holding-entry' || transaction.type === 'invest') {
    return 'invest';
  }
  return transaction.type === 'income' ? 'income' : 'expense';
}

/**
 * Returns the bounded [earliestMonth, latestMonth] range clamped to the
 * available transaction history plus the injected current month.
 */
export function heatmapMonthBounds(
  transactions: readonly Transaction[],
  today: ISODate,
): HeatmapMonthBounds {
  const currentMonth = monthKey(today);
  let earliestMonth = currentMonth;
  let latestMonth = currentMonth;

  for (const transaction of transactions) {
    const txMonth = transaction.date.slice(0, 7);
    if (!MONTH_PATTERN.test(txMonth)) continue;
    if (txMonth < earliestMonth) earliestMonth = txMonth;
    if (txMonth > latestMonth) latestMonth = txMonth;
  }

  return { earliestMonth, latestMonth };
}

/** Clamps a YYYY-MM month string within the computed heatmap bounds. */
export function clampHeatmapMonth(month: string, bounds: HeatmapMonthBounds): string {
  if (!MONTH_PATTERN.test(month)) return bounds.latestMonth;
  if (month < bounds.earliestMonth) return bounds.earliestMonth;
  if (month > bounds.latestMonth) return bounds.latestMonth;
  return month;
}

function daysCountInMonth(year: number, monthIndex1Based: number): number {
  return new Date(Date.UTC(year, monthIndex1Based, 0)).getUTCDate();
}

function bucketForAmount(amount: number, maxDayTotal: number): HeatmapBucket {
  if (amount <= 0 || maxDayTotal <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((amount / maxDayTotal) * 4))) as HeatmapBucket;
}

/**
 * Builds a single-pass monthly heatmap of daily totals and 5-level intensity
 * buckets for All, Income (with optional non-earned exclusion), Investment, or Expenses.
 */
export function buildMonthlyHeatmap(
  transactions: readonly Transaction[],
  options: MonthlyHeatmapOptions,
): MonthlyHeatmap {
  const {
    month,
    metric,
    excludeNonEarnedInflows = false,
  } = options;
  const [yearStr, monthStr] = month.split('-');
  const year = Number(yearStr);
  const monthNum = Number(monthStr);
  const daysInMonth = daysCountInMonth(year, monthNum);
  const firstWeekdayIndex = new Date(Date.UTC(year, monthNum - 1, 1)).getUTCDay();

  const days: HeatmapDay[] = Array.from({ length: daysInMonth }, (_, i) => {
    const dayOfMonth = i + 1;
    return {
      date: `${month}-${String(dayOfMonth).padStart(2, '0')}` as ISODate,
      dayOfMonth,
      total: 0,
      count: 0,
      bucket: 0,
      transactions: [],
      incomeTotal: 0,
      investmentTotal: 0,
      expenseTotal: 0,
    };
  });

  for (const transaction of transactions) {
    if (transaction.date.slice(0, 7) !== month) continue;
    const category = transactionMetric(transaction);
    if (metric !== 'all' && category !== metric) continue;
    if (excludeNonEarnedInflows && category === 'income' && NON_EARNED_SET.has(transaction.category)) {
      continue;
    }

    const day = Number(transaction.date.slice(8, 10));
    const entry = Number.isInteger(day) ? days[day - 1] : undefined;
    if (!entry) continue;
    entry.total += transaction.amount;
    entry.count += 1;
    entry.transactions.push(transaction);
    if (category === 'income') entry.incomeTotal += transaction.amount;
    else if (category === 'invest') entry.investmentTotal += transaction.amount;
    else entry.expenseTotal += transaction.amount;
  }

  let monthTotal = 0;
  let maxDayTotal = 0;
  let activeDays = 0;
  for (const entry of days) {
    monthTotal += entry.total;
    if (entry.total > maxDayTotal) maxDayTotal = entry.total;
    if (entry.total > 0) activeDays += 1;
  }

  for (const entry of days) {
    entry.bucket = bucketForAmount(entry.total, maxDayTotal);
  }

  return {
    month,
    metric,
    excludeNonEarnedInflows,
    monthTotal,
    maxDayTotal,
    activeDays,
    daysInMonth,
    firstWeekdayIndex,
    days,
  };
}
