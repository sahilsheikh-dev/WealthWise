import { createStressData } from '../stressData';
import type { ISODate, Transaction } from '../types';
import {
  buildMonthlyHeatmap,
  clampHeatmapMonth,
  heatmapMonthBounds,
  transactionMetric,
  type HeatmapBucket,
  type HeatmapMetric,
} from '../heatmap';

function makeTx(
  id: string,
  overrides: Partial<Transaction> = {},
): Transaction {
  return {
    id,
    type: 'expense',
    amount: 1000,
    category: 'Food',
    note: 'Lunch',
    date: '2026-04-10',
    ...overrides,
  };
}

function seededPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

describe('heatmap domain selector', () => {
  it('classifies linked holding-entry transactions strictly as invest', () => {
    const linked = makeTx('tx-linked', {
      type: 'expense',
      source: { kind: 'holding-entry', parentId: 'h1', entryId: 'e1' },
    });
    expect(transactionMetric(linked)).toBe('invest');
    expect(transactionMetric(makeTx('tx-invest', { type: 'invest' }))).toBe('invest');
    expect(transactionMetric(makeTx('tx-income', { type: 'income' }))).toBe('income');
    expect(transactionMetric(makeTx('tx-expense', { type: 'expense' }))).toBe('expense');
  });

  it('aggregates expense, income (with non-earned toggle), and invest independently for one month', () => {
    const txs: Transaction[] = [
      makeTx('e1', { type: 'expense', amount: 400, date: '2026-04-05' }),
      makeTx('e2', { type: 'expense', amount: 600, date: '2026-04-05' }),
      makeTx('e3', { type: 'expense', amount: 250, date: '2026-04-12' }),
      makeTx('i1', { type: 'income', category: 'Salary', amount: 50_000, date: '2026-04-01' }),
      makeTx('i2', { type: 'income', category: 'Withdrawal', amount: 10_000, date: '2026-04-15' }),
      makeTx('i3', { type: 'income', category: 'Own funds', amount: 5_000, date: '2026-04-15' }),
      makeTx('inv1', {
        type: 'invest',
        category: 'Mutual fund / SIP',
        amount: 8_000,
        date: '2026-04-10',
        source: { kind: 'holding-entry', parentId: 'h1', entryId: 'e1' },
      }),
      // Edge case: even if source holding-entry had expense type, it must only count as invest
      makeTx('inv2', {
        type: 'expense',
        category: 'Stocks / ETF',
        amount: 2_000,
        date: '2026-04-10',
        source: { kind: 'holding-entry', parentId: 'h2', entryId: 'e2' },
      }),
      // Different month should be ignored
      makeTx('other', { type: 'expense', amount: 99_999, date: '2026-03-31' }),
    ];

    const expenseMap = buildMonthlyHeatmap(txs, {
      month: '2026-04',
      metric: 'expense',
    });
    expect(expenseMap.daysInMonth).toBe(30);
    expect(expenseMap.monthTotal).toBe(1250);
    expect(expenseMap.maxDayTotal).toBe(1000);
    expect(expenseMap.activeDays).toBe(2);
    expect(expenseMap.days[4]?.total).toBe(1000);
    expect(expenseMap.days[4]?.count).toBe(2);
    expect(expenseMap.days[4]?.bucket).toBe(4);
    expect(expenseMap.days[11]?.total).toBe(250);
    expect(expenseMap.days[11]?.bucket).toBe(1);
    expect(expenseMap.days[9]?.total).toBe(0);
    expect(expenseMap.days[9]?.bucket).toBe(0);

    const incomeAll = buildMonthlyHeatmap(txs, {
      month: '2026-04',
      metric: 'income',
      excludeNonEarnedInflows: false,
    });
    expect(incomeAll.monthTotal).toBe(65_000);
    expect(incomeAll.days[0]?.total).toBe(50_000);
    expect(incomeAll.days[14]?.total).toBe(15_000);

    const incomeEarnedOnly = buildMonthlyHeatmap(txs, {
      month: '2026-04',
      metric: 'income',
      excludeNonEarnedInflows: true,
    });
    expect(incomeEarnedOnly.monthTotal).toBe(50_000);
    expect(incomeEarnedOnly.days[14]?.total).toBe(0);
    expect(incomeEarnedOnly.days[14]?.bucket).toBe(0);

    const investMap = buildMonthlyHeatmap(txs, {
      month: '2026-04',
      metric: 'invest',
    });
    expect(investMap.monthTotal).toBe(10_000);
    expect(investMap.days[9]?.total).toBe(10_000);
    expect(investMap.days[9]?.count).toBe(2);
  });

  it('handles leap-year February and empty months accurately', () => {
    const leap = buildMonthlyHeatmap([], { month: '2024-02', metric: 'expense' });
    expect(leap.daysInMonth).toBe(29);
    expect(leap.monthTotal).toBe(0);
    expect(leap.activeDays).toBe(0);

    const nonLeap = buildMonthlyHeatmap([], { month: '2025-02', metric: 'expense' });
    expect(nonLeap.daysInMonth).toBe(28);
  });

  it('aggregates All across Income, Investment, and Expenses without double-counting linked holding-entry', () => {
    const txs: Transaction[] = [
      makeTx('inc-1', { type: 'income', amount: 50_000, category: 'Salary', date: '2026-04-01' }),
      makeTx('inv-1', {
        type: 'expense',
        amount: 5_000,
        category: 'Mutual Fund',
        date: '2026-04-01',
        source: { kind: 'holding-entry', parentId: 'h1', entryId: 'e1' },
      }),
      makeTx('exp-1', { type: 'expense', amount: 1_200, category: 'Food', date: '2026-04-05' }),
      makeTx('inv-2', { type: 'invest', amount: 3_000, category: 'PPF', date: '2026-04-10' }),
    ];

    const allMap = buildMonthlyHeatmap(txs, { month: '2026-04', metric: 'all' });
    expect(allMap.monthTotal).toBe(59_200);
    expect(allMap.activeDays).toBe(3);
    expect(allMap.days[0]?.total).toBe(55_000);
    expect(allMap.days[0]?.count).toBe(2);
    expect(allMap.days[4]?.total).toBe(1_200);
    expect(allMap.days[9]?.total).toBe(3_000);

    // Linked holding-entry is not double-counted in expense
    const expMap = buildMonthlyHeatmap(txs, { month: '2026-04', metric: 'expense' });
    expect(expMap.monthTotal).toBe(1_200);
  });

  it('computes bounded month navigation clamped to data range and injected today', () => {
    const txs = [
      makeTx('old', { date: '2024-06-15' }),
      makeTx('future', { date: '2026-07-01' }),
    ];
    const bounds = heatmapMonthBounds(txs, '2026-04-20');
    expect(bounds).toEqual({
      earliestMonth: '2024-06',
      latestMonth: '2026-07',
    });
    expect(clampHeatmapMonth('2023-01', bounds)).toBe('2024-06');
    expect(clampHeatmapMonth('2026-05', bounds)).toBe('2026-05');
    expect(clampHeatmapMonth('2027-01', bounds)).toBe('2026-07');

    const emptyBounds = heatmapMonthBounds([], '2026-04-20');
    expect(emptyBounds).toEqual({
      earliestMonth: '2026-04',
      latestMonth: '2026-04',
    });
  });

  it('matches an independent seeded oracle across metrics and months', () => {
    const rand = seededPrng(0x5EED44);
    const categoriesEarned = ['Salary', 'Freelance', 'Interest'];
    const categoriesNonEarned = ['Withdrawal', 'Own funds'];
    const txs: Transaction[] = [];

    for (let i = 0; i < 400; i += 1) {
      const m = 1 + Math.floor(rand() * 4); // 2026-01 .. 2026-04
      const d = 1 + Math.floor(rand() * 28);
      const roll = rand();
      const type: Transaction['type'] = roll < 0.6 ? 'expense' : roll < 0.85 ? 'income' : 'invest';
      const category = type === 'income'
        ? (rand() < 0.7
          ? categoriesEarned[Math.floor(rand() * categoriesEarned.length)]!
          : categoriesNonEarned[Math.floor(rand() * categoriesNonEarned.length)]!)
        : type === 'invest'
          ? 'Mutual fund / SIP'
          : 'Food';
      txs.push(makeTx(`seed-${i}`, {
        type,
        category,
        amount: Math.floor(rand() * 10_000) + 100,
        date: `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` as ISODate,
        source: type === 'invest' && rand() < 0.5
          ? { kind: 'holding-entry', parentId: 'h1', entryId: `e-${i}` }
          : undefined,
      }));
    }

    const metrics: HeatmapMetric[] = ['expense', 'income', 'invest'];
    for (const metric of metrics) {
      for (const excludeNonEarnedInflows of [false, true]) {
        const result = buildMonthlyHeatmap(txs, {
          month: '2026-03',
          metric,
          excludeNonEarnedInflows,
        });

        // Independent oracle
        const expectedDaily = new Array<number>(31).fill(0);
        for (const tx of txs) {
          if (!tx.date.startsWith('2026-03-')) continue;
          const m: HeatmapMetric = tx.source?.kind === 'holding-entry' || tx.type === 'invest'
            ? 'invest'
            : tx.type === 'income'
              ? 'income'
              : 'expense';
          if (m !== metric) continue;
          if (metric === 'income' && excludeNonEarnedInflows && categoriesNonEarned.includes(tx.category)) {
            continue;
          }
          const day = Number(tx.date.slice(8, 10));
          expectedDaily[day - 1] += tx.amount;
        }
        const expectedMax = Math.max(0, ...expectedDaily);
        const expectedSum = expectedDaily.reduce((s, v) => s + v, 0);

        expect(result.monthTotal).toBe(expectedSum);
        expect(result.maxDayTotal).toBe(expectedMax);
        for (let idx = 0; idx < 31; idx += 1) {
          const total = expectedDaily[idx]!;
          const expectedBucket: HeatmapBucket = total <= 0 || expectedMax <= 0
            ? 0
            : (Math.min(4, Math.max(1, Math.ceil((total / expectedMax) * 4))) as HeatmapBucket);
          expect(result.days[idx]?.total).toBe(total);
          expect(result.days[idx]?.bucket).toBe(expectedBucket);
        }
      }
    }
  });

  it('computes monthly heatmaps on 50-year and 126-year stress fixtures within budget', () => {
    const today: ISODate = '2026-04-20';
    for (const years of [50, 126] as const) {
      let seq = 0;
      const txs = createStressData({
        today,
        years,
        seed: 0x44_00 + years,
        newId: () => `s-${years}-${++seq}`,
      }).transactions;
      const start = performance.now();
      const bounds = heatmapMonthBounds(txs, today);
      const map = buildMonthlyHeatmap(txs, {
        month: '2026-04',
        metric: 'all',
      });
      const elapsedMs = performance.now() - start;

      expect(bounds.latestMonth >= '2026-04').toBe(true);
      expect(map.daysInMonth).toBe(30);
      expect(elapsedMs).toBeLessThan(250);
    }
  });

  it('ignores invalid dates/days and handles empty trailing-12m-p95 and month clamping edge cases', () => {
    const txs = [
      { id: 'bad-month', type: 'expense' as const, amount: 100, category: 'Food', note: '', date: '2026-13-01' },
      { id: 'bad-day-nan', type: 'expense' as const, amount: 100, category: 'Food', note: '', date: '2026-04-xx' },
      { id: 'bad-day-0', type: 'expense' as const, amount: 100, category: 'Food', note: '', date: '2026-04-00' },
      { id: 'bad-day-31', type: 'expense' as const, amount: 100, category: 'Food', note: '', date: '2026-04-31' },
    ];
    const bounds = heatmapMonthBounds(txs, '2026-04-15');
    expect(bounds).toEqual({ earliestMonth: '2026-04', latestMonth: '2026-04' });
    expect(clampHeatmapMonth('invalid', bounds)).toBe('2026-04');
    expect(clampHeatmapMonth('2025-01', bounds)).toBe('2026-04');
    expect(clampHeatmapMonth('2027-01', bounds)).toBe('2026-04');

    const emptyMap = buildMonthlyHeatmap([], {
      month: '2026-04',
      metric: 'all',
    });
    expect(emptyMap.maxDayTotal).toBe(0);
    expect(emptyMap.days.every((day) => day.bucket === 0)).toBe(true);
  });
});
