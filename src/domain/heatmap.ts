import { monthKey, shiftMonth } from './dates';
import { NON_EARNED_INCOME_CATEGORIES, type ISODate, type Transaction } from './types';

export type HeatmapMetric = 'expense' | 'income' | 'invest';
export type HeatmapScaleMode = 'month-max' | 'trailing-12m-p95';
export type HeatmapBucket = 0 | 1 | 2 | 3 | 4;

export type HeatmapDay = {
  date: ISODate;
  dayOfMonth: number;
  total: number;
  count: number;
  bucket: HeatmapBucket;
  transactions: Transaction[];
};

export type HeatmapMonthBounds = {
  earliestMonth: string;
  latestMonth: string;
};

export type MonthlyHeatmapOptions = {
  month: string;
  metric: HeatmapMetric;
  excludeNonEarnedInflows?: boolean;
  scaleMode?: HeatmapScaleMode;
};

export type MonthlyHeatmap = {
  month: string;
  metric: HeatmapMetric;
  scaleMode: HeatmapScaleMode;
  excludeNonEarnedInflows: boolean;
  monthTotal: number;
  maxDayTotal: number;
  scaleCap: number;
  activeDays: number;
  daysInMonth: number;
  firstWeekdayIndex: number;
  days: HeatmapDay[];
  bucketThresholds: [number, number, number, number];
};

const NON_EARNED_SET = new Set<string>(NON_EARNED_INCOME_CATEGORIES);
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Maps a transaction to its single mutually-exclusive heatmap metric.
 * Linked holding-entry transactions count only as Investment.
 */
export function transactionMetric(transaction: Transaction): HeatmapMetric {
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

function bucketForAmount(amount: number, scaleCap: number): HeatmapBucket {
  if (amount <= 0 || scaleCap <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((amount / scaleCap) * 4))) as HeatmapBucket;
}

function percentile95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * 0.95) - 1));
  return sorted[index] ?? 0;
}

/**
 * Builds a single-pass monthly heatmap of daily totals and 5-level intensity
 * buckets for Expense, Income (with optional non-earned exclusion), or Investment.
 */
export function buildMonthlyHeatmap(
  transactions: readonly Transaction[],
  options: MonthlyHeatmapOptions,
): MonthlyHeatmap {
  const {
    month,
    metric,
    excludeNonEarnedInflows = false,
    scaleMode = 'month-max',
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
    };
  });

  const trailingStart = scaleMode === 'trailing-12m-p95' ? shiftMonth(month, -11) : month;
  const trailingDailyTotals = scaleMode === 'trailing-12m-p95' ? new Map<ISODate, number>() : null;

  for (const transaction of transactions) {
    if (transactionMetric(transaction) !== metric) continue;
    if (metric === 'income' && excludeNonEarnedInflows && NON_EARNED_SET.has(transaction.category)) {
      continue;
    }

    const txMonth = transaction.date.slice(0, 7);
    if (trailingDailyTotals && txMonth >= trailingStart && txMonth <= month) {
      trailingDailyTotals.set(
        transaction.date,
        (trailingDailyTotals.get(transaction.date) ?? 0) + transaction.amount,
      );
    }

    if (txMonth !== month) continue;
    const day = Number(transaction.date.slice(8, 10));
    const entry = Number.isInteger(day) ? days[day - 1] : undefined;
    if (!entry) continue;
    entry.total += transaction.amount;
    entry.count += 1;
    entry.transactions.push(transaction);
  }

  let monthTotal = 0;
  let maxDayTotal = 0;
  let activeDays = 0;
  for (const entry of days) {
    monthTotal += entry.total;
    if (entry.total > maxDayTotal) maxDayTotal = entry.total;
    if (entry.total > 0) activeDays += 1;
  }

  const trailingCap = trailingDailyTotals
    ? percentile95([...trailingDailyTotals.values()].filter((value) => value > 0))
    : 0;
  const scaleCap = scaleMode === 'trailing-12m-p95' && trailingCap > 0 ? trailingCap : maxDayTotal;

  for (const entry of days) {
    entry.bucket = bucketForAmount(entry.total, scaleCap);
  }

  const bucketThresholds: [number, number, number, number] = [
    Math.round(scaleCap * 0.25),
    Math.round(scaleCap * 0.5),
    Math.round(scaleCap * 0.75),
    Math.round(scaleCap),
  ];

  return {
    month,
    metric,
    scaleMode,
    excludeNonEarnedInflows,
    monthTotal,
    maxDayTotal,
    scaleCap,
    activeDays,
    daysInMonth,
    firstWeekdayIndex,
    days,
    bucketThresholds,
  };
}
