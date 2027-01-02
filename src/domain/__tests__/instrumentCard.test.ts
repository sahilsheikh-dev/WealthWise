import { buildInstrumentCardModel } from '../instrumentCard';
import { listInstruments } from '../instruments';
import { buildPortfolioRows } from '../portfolio';
import type { AppData, ManualHolding } from '../types';
import { mockAppData } from '../../mock/data';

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
    expect(textContent(model.subtitle)).toBe('Collectibles');
    expect(textContent(model.subtitle)).not.toContain('Custom');
  });

  it('uses only real holdings as investment instruments', () => {
    expect(listInstruments(mockAppData, context.asOf).map(({ id }) => id))
      .toEqual(mockAppData.holdings.map(({ id }) => id));
  });

  it('omits progress bars, statuses, value captions, and action buttons on list cards', () => {
    const model = buildInstrumentCardModel(rowFor(mockAppData, 'holding-fd'), context);
    expect(model.valueCaption).toBe('');
    expect(model.statuses).toEqual([]);
    expect(model.progressPct).toBeUndefined();
    expect(model.headerAction).toEqual({ id: 'entries', label: 'Details' });
    expect(model.actions).toEqual([]);
    expect(textContent(model.subtitle)).toBe('Fixed deposit');
  });

  it('shows ₹0.00 (+0.00%) in neutral tone for Cash/Bank holdings and uniform gain/return for return-capable holdings', () => {
    const cashModel = buildInstrumentCardModel(rowFor(mockAppData, 'holding-cash'), context);
    expect(textContent(cashModel.subtitle)).toBe('Cash');
    expect(cashModel.description).toEqual([{ text: '₹0.00 (+0.00%)' }]);
    expect(cashModel.gainTone).toBe('neutral');

    const sipModel = buildInstrumentCardModel(rowFor(mockAppData, 'holding-sip'), context);
    expect(textContent(sipModel.subtitle)).toBe('Mutual fund / SIP');
    expect(textContent(sipModel.description)).toMatch(/[+-]amount:\d+/);
    expect(textContent(sipModel.description)).not.toContain('Absolute return');
    expect(textContent(sipModel.description)).not.toContain('XIRR');
  });

  it('rejects rows missing their holding', () => {
    const row = rowFor(mockAppData, 'holding-fd');
    expect(() => buildInstrumentCardModel({ ...row, holding: undefined }, context)).toThrow('missing its holding');
  });

  it('computes net-invested gain/percentage with green/red/neutral tones, withdrawals, and ₹0.00 (+0.00%) fallback', () => {
    const manualGain: ManualHolding = {
      id: 'manual-gain',
      kind: 'manual',
      name: 'Direct equity',
      type: 'Stocks / ETF',
      invested: 12_000,
      value: 15_000,
      valueAsOf: context.asOf,
      logs: [],
    };
    const manualLoss: ManualHolding = {
      id: 'manual-loss',
      kind: 'manual',
      name: 'Loss holding',
      type: 'Stocks / ETF',
      invested: 15_000,
      value: 12_000,
      valueAsOf: context.asOf,
      logs: [],
    };
    const manualWithdrawn: ManualHolding = {
      id: 'manual-withdrawn',
      kind: 'manual',
      name: 'Withdrawn holding',
      type: 'Mutual fund / SIP',
      invested: 10_000,
      value: 7_500,
      valueAsOf: context.asOf,
      logs: [
        { id: 'w1', date: '2026-09-01', kind: 'Withdrawal', amount: 4_000, note: 'Partial withdrawal' },
      ],
    };
    const manualZero: ManualHolding = {
      id: 'manual-zero',
      kind: 'manual',
      name: 'Zero basis',
      type: 'Gold',
      invested: 0,
      value: 0,
      valueAsOf: context.asOf,
      logs: [],
    };
    const manualZeroInvestedWithValue: ManualHolding = {
      id: 'manual-zero-invested',
      kind: 'manual',
      name: 'Zero invested',
      type: 'Gold',
      invested: 0,
      value: 500,
      valueAsOf: context.asOf,
      logs: [],
    };
    const data: AppData = {
      ...mockAppData,
      holdings: [
        ...mockAppData.holdings,
        manualGain,
        manualLoss,
        manualWithdrawn,
        manualZero,
        manualZeroInvestedWithValue,
      ],
    };

    const gainModel = buildInstrumentCardModel(rowFor(data, manualGain.id), context);
    expect(gainModel.description).toEqual([
      { text: '+' },
      { amount: 3_000 },
      { text: ' (+25.00%)' },
    ]);
    expect(gainModel.gainTone).toBe('ok');

    const lossModel = buildInstrumentCardModel(rowFor(data, manualLoss.id), context);
    expect(lossModel.description).toEqual([
      { text: '-' },
      { amount: 3_000 },
      { text: ' (-20.00%)' },
    ]);
    expect(lossModel.gainTone).toBe('err');

    // Net invested = 10,000 - 4,000 = 6,000; current value = 7,500 => +1,500 (+25.00%)
    const withdrawnModel = buildInstrumentCardModel(rowFor(data, manualWithdrawn.id), context);
    expect(withdrawnModel.description).toEqual([
      { text: '+' },
      { amount: 1_500 },
      { text: ' (+25.00%)' },
    ]);
    expect(withdrawnModel.gainTone).toBe('ok');

    const zeroModel = buildInstrumentCardModel(rowFor(data, manualZero.id), context);
    expect(zeroModel.description).toEqual([{ text: '₹0.00 (+0.00%)' }]);
    expect(zeroModel.gainTone).toBe('neutral');

    const zeroInvestedModel = buildInstrumentCardModel(rowFor(data, manualZeroInvestedWithValue.id), context);
    expect(zeroInvestedModel.description).toEqual([{ text: '₹0.00 (+0.00%)' }]);
    expect(zeroInvestedModel.gainTone).toBe('neutral');
  });
});
