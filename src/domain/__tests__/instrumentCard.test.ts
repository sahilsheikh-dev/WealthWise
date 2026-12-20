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

  it('omits gain description for Cash/Bank holdings and includes gain/return for return-capable holdings', () => {
    const cashModel = buildInstrumentCardModel(rowFor(mockAppData, 'holding-cash'), context);
    expect(textContent(cashModel.subtitle)).toBe('Cash');
    expect(cashModel.description).toEqual([]);

    const sipModel = buildInstrumentCardModel(rowFor(mockAppData, 'holding-sip'), context);
    expect(textContent(sipModel.subtitle)).toBe('Mutual fund / SIP');
    expect(textContent(sipModel.description)).toMatch(/[+-]amount:\d+/);
  });

  it('rejects rows missing their holding', () => {
    const row = rowFor(mockAppData, 'holding-fd');
    expect(() => buildInstrumentCardModel({ ...row, holding: undefined }, context)).toThrow('missing its holding');
  });

  it('separates signed absolute gain amounts and percentages and hides null percentages', () => {
    const manualGain: ManualHolding = {
      id: 'manual-gain',
      kind: 'manual',
      name: 'Direct equity',
      type: 'Stocks / ETF',
      invested: 10_000,
      value: 12_500,
      valueAsOf: context.asOf,
      logs: [],
    };
    const manualZero: ManualHolding = {
      id: 'manual-zero',
      kind: 'manual',
      name: 'Zero basis',
      type: 'Gold',
      invested: 0,
      value: 500,
      valueAsOf: context.asOf,
      logs: [],
    };
    const data: AppData = {
      ...mockAppData,
      holdings: [...mockAppData.holdings, manualGain, manualZero],
    };

    const gainModel = buildInstrumentCardModel(rowFor(data, manualGain.id), context);
    expect(gainModel.description).toEqual([
      { text: '+' },
      { amount: 2_500 },
      { text: ' (+25.0% Absolute return)' },
    ]);

    const zeroModel = buildInstrumentCardModel(rowFor(data, manualZero.id), context);
    expect(zeroModel.description).toEqual([
      { text: '+' },
      { amount: 500 },
      { text: ' (Absolute return unavailable)' },
    ]);
  });
});
