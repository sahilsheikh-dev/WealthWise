import { buildInstrumentCardModel } from '../instrumentCard';
import { listInstruments } from '../instruments';
import { buildPortfolioRows } from '../portfolio';
import type { AppData, ManualHolding } from '../types';
import { mockAppData } from '../../mock/data';
import { formatDate } from '../../lib/format';

const context = {
  asOf: '2026-10-10',
  totalAssets: 500_000,
};

function rowFor(data: AppData, id: string) {
  const row = buildPortfolioRows(data, context.asOf).find((item) => item.id === id);
  if (!row) throw new Error(`Fixture row "${id}" missing.`);
  return row;
}

function textContent(segments: ({ text: string } | { amount: number })[]) {
  return segments.map((segment) =>
    'text' in segment ? segment.text : `amount:${segment.amount}`,
  ).join('');
}

describe('buildInstrumentCardModel', () => {
  it('displays the custom holding name instead of the generic Custom type', () => {
    const customHolding: ManualHolding = {
      id: 'custom-holding',
      kind: 'manual',
      name: 'Collection',
      type: 'Custom',
      customTypeName: 'Collectibles',
      invested: 1_000,
      value: 1_200,
      valueAsOf: context.asOf,
      logs: [],
    };
    const data: AppData = {
      ...mockAppData,
      holdings: [...mockAppData.holdings, customHolding],
    };
    const model = buildInstrumentCardModel(rowFor(data, customHolding.id), context);
    expect(textContent(model.subtitle)).toContain('Collectibles');
    expect(textContent(model.subtitle)).not.toContain('Custom');
  });

  it('uses only real holdings as investment instruments', () => {
    expect(listInstruments(mockAppData, context.asOf).map(({ id }) => id))
      .toEqual(mockAppData.holdings.map(({ id }) => id));
  });

  it('includes stale-value status and an update action', () => {
    const data = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-fd'
        ? { ...holding, valueAsOf: '2026-01-01' }
        : holding),
    };
    const model = buildInstrumentCardModel(rowFor(data, 'holding-fd'), context);
    expect(model.valueCaption).toBe('Updated 282 days ago');
    expect(model.statuses).toContainEqual({ label: 'Stale value', tone: 'neutral' });
    expect(model.progressPct).toBeUndefined();
    expect(model.headerAction.id).toBe('entries');
    expect(model.actions.map(({ id }) => id)).toEqual(['withdraw', 'update']);
  });

  it('shows days since a fresh manual value and keeps the update action', () => {
    const data = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-fd'
        ? { ...holding, valueAsOf: '2026-10-01' }
        : holding),
    };
    const model = buildInstrumentCardModel(rowFor(data, 'holding-fd'), context);
    expect(model.valueCaption).toBe('Updated 9 days ago');
    expect(model.statuses).toEqual([]);
    expect(model.actions.map(({ id }) => id)).toEqual(['withdraw', 'update']);
  });

  it('uses configured accrual labels and suggested hand-priced methods on cards', () => {
    const accrualData = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-fd'
        ? { ...holding, valuationMethod: 'accrual' as const, maturityDate: '2030-01-01' }
        : holding),
    };
    const accrualCard = buildInstrumentCardModel(rowFor(accrualData, 'holding-fd'), context);
    expect(accrualCard.valueCaption).toBe('Estimated');

    const pricedData = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-cash'
        ? {
          ...holding, type: 'Gold' as const, valuationMethod: undefined,
          logs: [{ id: 'priced', date: '2026-10-01', amount: 1_000, price: 100, kind: 'Deposit' as const, note: '' }],
        }
        : holding),
    };
    const pricedCard = buildInstrumentCardModel(rowFor(pricedData, 'holding-cash'), context);
    expect(pricedCard.valueCaption).toBe('Value date unknown');
    expect(pricedCard.statuses).toContainEqual({ label: 'Stale value', tone: 'neutral' });
    expect(pricedCard.actions.find(({ id }) => id === 'update')?.label).toBe('Update price');
  });

  it('shows only supplied maturity and last recurring-contribution dates', () => {
    const datedData = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-sip'
        ? {
          ...holding,
          valuationMethod: 'accrual' as const,
          maturityDate: '2030-01-01',
          logs: [
            { id: 'sip-older', date: '2026-09-10', amount: 1_000, note: '', kind: 'Deposit' as const },
            { id: 'sip-withdrawal', date: '2026-10-01', amount: 100, note: '', kind: 'Withdrawal' as const },
            { id: 'sip-latest', date: '2026-09-20', amount: 1_000, note: '', kind: 'Deposit' as const },
          ],
        }
        : holding),
    };
    const dated = buildInstrumentCardModel(rowFor(datedData, 'holding-sip'), context);
    expect(dated.valueCaption).toBe('Estimated');
    expect(dated.completionLine).toBe(
      `Maturity date: ${formatDate('2030-01-01')}`,
    );

    const undatedData = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-sip'
        ? { ...holding, maturityDate: undefined, logs: [] }
        : holding),
    };
    expect(buildInstrumentCardModel(rowFor(undatedData, 'holding-sip'), context).completionLine)
      .toBeUndefined();
  });

  it('flags stale manual valuations on recurring-plan cards', () => {
    const data = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-sip'
        ? { ...holding, actualValue: 25_000, actualValueDate: '2026-01-01', valuationMethod: 'manual' as const }
        : holding),
    };
    const model = buildInstrumentCardModel(rowFor(data, 'holding-sip'), context);
    expect(model.valueCaption).toBe('Updated 282 days ago');
    expect(model.statuses).toContainEqual({ label: 'Stale value', tone: 'neutral' });
  });

  it('keeps legacy fixed-deposit entries visible without offering new deposits', () => {
    const data = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-fd'
        ? {
          ...holding,
          valueAsOf: '2026-10-10',
          logs: [{ id: 'legacy', date: '2026-10-01', amount: 100, kind: 'Deposit' as const, note: '' }],
        }
        : holding),
    };
    const model = buildInstrumentCardModel(rowFor(data, 'holding-fd'), context);

    expect(model.actions.map(({ id }) => id)).toEqual(['withdraw', 'update']);
    expect(model.helperLine).toContain('Entries from earlier are kept.');
  });

  it('shows unknown value dates and disables withdrawal for a zero-value manual holding', () => {
    const data = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-pf'
        ? { ...holding, value: 0, invested: 0, valueAsOf: undefined }
        : holding),
    };
    const model = buildInstrumentCardModel(rowFor(data, 'holding-pf'), context);
    expect(model.valueCaption).toBe('Value date unknown');
    expect(model.actions.find(({ id }) => id === 'withdraw')).toMatchObject({ disabled: true });
  });

  it('shows next due and the common holding actions for a plan, with overdue and completed states', () => {
    const overdueData = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-sip'
        ? { ...holding, trackFrom: '2026-01-01', logs: [] }
        : holding),
    };
    const overdueRow = rowFor(overdueData, 'holding-sip');
    const overdue = buildInstrumentCardModel(overdueRow, { ...context, asOf: '2026-06-15' });
    expect(overdue.nextLine).toBeDefined();
    expect(textContent(overdue.nextLine ?? [])).toMatch(/^Next:/);
    expect(overdue.nextLine?.some((segment) => 'amount' in segment)).toBe(true);
    expect(overdue.behindLine).toMatch(/\d+ behind/);
    expect(overdue.statuses.some(({ label }) => label.includes('overdue'))).toBe(true);
    expect(overdue.headerAction.id).toBe('entries');
    expect(overdue.actions.map(({ id }) => id)).toEqual(['deposit', 'withdraw', 'update']);
    expect(overdue.progressPct).toBeUndefined();
    expect(textContent(overdue.description)).not.toContain('contributions');
    expect(textContent(overdue.description)).not.toContain('logged since tracking began');

    const stoppedData = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-sip'
        ? { ...holding, stopDate: '2026-06-15' }
        : holding),
    };
    const stopped = buildInstrumentCardModel(rowFor(stoppedData, 'holding-sip'), { ...context, asOf: '2026-06-15' });
    expect(stopped.actions.find(({ id }) => id === 'stop')).toBeUndefined();

    const completedData = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-sip'
        ? {
          ...holding,
          tenureYears: 1,
          startDate: '2020-01-01',
          trackFrom: '2020-01-01',
          logs: Array.from({ length: 12 }, (_, index) => ({
            id: `completed-${index}`,
            date: `2020-${String(index + 1).padStart(2, '0')}-01`,
            amount: holding.kind === 'plan' ? holding.amount : 0,
            note: '',
            kind: 'Deposit' as const,
          })),
        }
        : holding),
    };
    const completed = buildInstrumentCardModel(rowFor(completedData, 'holding-sip'), { ...context, asOf: '2026-10-10' });
    expect(completed.statuses).toContainEqual({ label: 'Completed', tone: 'ok' });
    expect(completed.nextLine).toBeUndefined();
  });

  it('shows ledger-based plan values and rejects rows without their holding', () => {
    const data = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-sip'
        ? { ...holding, actualValue: null, actualValueDate: null }
        : holding),
    };
    expect(buildInstrumentCardModel(rowFor(data, 'holding-sip'), context).valueCaption).toBe('Value not updated');
    expect(() => buildInstrumentCardModel({
      id: 'missing', kind: 'manual', name: 'Missing', type: 'Other',
      invested: 0, value: 0, gain: 0, costRecovered: false, gainPct: null,
    }, context)).toThrow('missing its holding');
  });

  it('covers untracked plan snapshots and negative manual holdings without an asset total', () => {
    const planData = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-sip'
        ? { ...holding, actualValue: 12_000, actualValueDate: '2026-10-01' }
        : holding),
    };
    const planRow = rowFor(planData, 'holding-sip');
    const plan = buildInstrumentCardModel({ ...planRow, value: 0 }, { ...context, totalAssets: 0 });
    expect(plan.valueCaption).toBe('Updated 9 days ago');
    expect(plan.actions.find(({ id }) => id === 'withdraw'))
      .toMatchObject({ disabled: true, accessibilityHint: 'Nothing to withdraw' });

    const lossData = {
      ...mockAppData,
      holdings: mockAppData.holdings.map((holding) => holding.id === 'holding-cash'
        ? { ...holding, type: 'Fixed deposit' as const, invested: 1_000, value: 500, valueAsOf: '2026-10-01',
          logs: [{ id: 'loss-deposit', date: '2025-10-01', amount: 1_000, note: '', kind: 'Deposit' as const }] }
        : holding),
    };
    const loss = buildInstrumentCardModel(
      rowFor(lossData, 'holding-cash'),
      { ...context, totalAssets: 0 },
    );
    expect(loss.progressPct).toBeUndefined();
    expect(loss.description[0]).toEqual({ text: '-' });
  });

  it('separates signed absolute gain amounts and percentages and hides null percentages', () => {
    const row = rowFor(mockAppData, 'holding-fd');
    const positive = buildInstrumentCardModel({ ...row, gain: 250, gainPct: 12.5 }, context);
    expect(positive.description).toEqual([
      { text: '+' },
      { amount: 250 },
      { text: ' (+12.5% Absolute return)' },
    ]);

    const negative = buildInstrumentCardModel({ ...row, gain: -75, gainPct: -7.5 }, context);
    expect(negative.description).toEqual([
      { text: '-' },
      { amount: 75 },
      { text: ' (-7.5% Absolute return)' },
    ]);

    const zero = buildInstrumentCardModel({ ...row, gain: 0, gainPct: 0 }, context);
    expect(zero.description).toEqual([
      { text: '+' },
      { amount: 0 },
      { text: ' (0.0% Absolute return)' },
    ]);

    const unsupported = buildInstrumentCardModel({ ...row, gain: 20, gainPct: null }, context);
    expect(unsupported.description).toEqual([
      { text: '+' },
      { amount: 20 },
      { text: ' (Absolute return unavailable)' },
    ]);
  });

});
