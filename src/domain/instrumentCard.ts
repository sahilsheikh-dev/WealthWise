import { valueStaleness } from './holdingActions';
import { holdingCapabilities } from './holdingCapabilities';
import { behindBy, projection } from './sip';
import { planSchedule } from './schedule';
import { isCashOrBankHoldingType } from './portfolio';
import { suggestedValuationMethod } from './valuation';
import type { Holding, ISODate } from './types';
import type { PortfolioRow } from './portfolio';
import { formatDate } from '../lib/format';
import { financialTypeLabel } from './typeLabels';

export type InstrumentCardTextSegment = { text: string } | { amount: number };

export type InstrumentCardAction = {
  id: 'deposit' | 'withdraw' | 'entries' | 'edit' | 'update' | 'stop';
  label: string;
  disabled?: boolean;
  accessibilityHint?: string;
};

export type InstrumentCardStatus = {
  label: string;
  tone: 'ok' | 'primary' | 'err' | 'neutral';
};

export type InstrumentCardModel = {
  kind: PortfolioRow['kind'];
  name: string;
  subtitle: InstrumentCardTextSegment[];
  value: number;
  valueCaption: string;
  progressPct?: number;
  progressCaption: string;
  description: InstrumentCardTextSegment[];
  completionLine?: string;
  nextLine?: InstrumentCardTextSegment[];
  behindLine?: string;
  helperLine?: string;
  statuses: InstrumentCardStatus[];
  pendingDueCount?: number;
  pendingDueAmount?: number;
  headerAction: InstrumentCardAction;
  actions: InstrumentCardAction[];
};

export type InstrumentCardContext = {
  asOf: ISODate;
  totalAssets: number;
};

export function buildInstrumentCardModel(row: PortfolioRow, ctx: InstrumentCardContext): InstrumentCardModel {
  const canWithdraw = row.value >= 1;
  const holding = row.holding;
  if (!holding) {
    throw new Error(`Portfolio row "${row.id}" is missing its holding.`);
  }

  if (holding.kind === 'plan') {
    const capabilities = holdingCapabilities(holding.type);
    const method = holding.valuationMethod ?? suggestedValuationMethod(
      holding.type,
      holding.logs.some((entry) => entry.price !== undefined),
      holding.ratePct,
    );
    const schedule = planSchedule(holding, ctx.asOf);
    void projection(holding);
    const overdue = behindBy(holding, ctx.asOf);
    const returnSuffix = formatPlanReturnSuffix(row.returnSummary);
    const valueDate = method === 'unitsPrice'
      ? holding.priceAsOf
      : holding.actualValueDate;
    const stale = valueStaleness(valueDate ?? undefined, ctx.asOf);
    const statuses: InstrumentCardStatus[] = [];
    if (overdue > 0 && schedule.summary.nextDue) {
      statuses.push({ label: `${schedule.summary.overdue} overdue`, tone: 'err' });
    }
    if ((method === 'manual' || method === 'unitsPrice') && stale.stale) {
      statuses.push({ label: 'Stale value', tone: 'neutral' });
    }
    if (!schedule.summary.nextDue) statuses.push({ label: 'Completed', tone: 'ok' });
    const helperLines = [
      ...(row.costRecovered ? ['Cost recovered'] : []),
    ];
    const completionLine = holdingCompletionLine(holding);
    return {
      kind: 'plan',
      name: holding.name,
      subtitle: [
        { text: `${financialTypeLabel(holding.type, holding.customTypeName)}, invested ` },
        { amount: row.invested },
      ],
      value: row.value,
      valueCaption: holding.valuationMethod === 'accrual'
        ? 'Estimated'
        : valueDate
          ? `Updated ${stale.days ?? 0} days ago`
          : 'Value not updated',
      progressCaption: '',
      description: [
        { text: row.gain >= 0 ? '+' : '-' },
        { amount: Math.abs(row.gain) },
        { text: ` (${returnSuffix})` },
      ],
      ...(completionLine ? { completionLine } : {}),
      ...(helperLines.length > 0 ? { helperLine: helperLines.join(' ') } : {}),
      ...(schedule.summary.nextDue ? {
        nextLine: [
          { text: `Next: ${formatDate(schedule.summary.nextDue.dueDate)}, ` },
          { amount: schedule.summary.nextDue.amount },
        ],
      } : {}),
      ...(overdue > 0 && schedule.summary.nextDue ? { behindLine: `${overdue} behind` } : {}),
      statuses,
      pendingDueCount: schedule.summary.overdue + schedule.summary.ongoing,
      pendingDueAmount: schedule.rows.find((row) => row.status === 'overdue' || row.status === 'ongoing')?.amount ?? 0,
      headerAction: { id: 'entries', label: 'Entries' },
      actions: [
        ...(capabilities.entries ? [{ id: 'deposit' as const, label: 'Deposit' }] : []),
        { id: 'withdraw', label: 'Withdraw', disabled: !canWithdraw, accessibilityHint: canWithdraw ? undefined : 'Nothing to withdraw' },
        { id: 'update', label: method === 'unitsPrice' ? 'Update price' : 'Update value' },
      ],
    };
  }

  const capabilities = holdingCapabilities(holding.type);
  const method = holding.valuationMethod ?? suggestedValuationMethod(
    holding.type,
    holding.logs.some((entry) => entry.price !== undefined),
    holding.ratePct,
  );
  const date = method === 'unitsPrice' ? holding.priceAsOf : holding.valueAsOf;
  const updateAge = valueStaleness(date, ctx.asOf);
  const valueCaption = holding.valuationMethod === 'accrual'
    ? 'Estimated'
    : !date
    ? 'Value date unknown'
    : `Updated ${updateAge.days ?? 0} days ago`;
  const cashOrBank = isCashOrBankHoldingType(holding.type);
  const helperLines = [
    ...(row.costRecovered ? ['Cost recovered'] : []),
    ...(!capabilities.entries && holding.logs.length > 0 ? ['Entries from earlier are kept.'] : []),
  ];
  const completionLine = cashOrBank ? undefined : holdingCompletionLine(holding);
  return {
    kind: 'manual',
    name: holding.name,
    subtitle: cashOrBank
      ? [{ text: financialTypeLabel(holding.type, holding.customTypeName) }]
      : [{ text: `${financialTypeLabel(holding.type, holding.customTypeName)}, invested ` }, { amount: row.invested }],
    value: row.value,
    valueCaption: cashOrBank ? 'Balance' : valueCaption,
    progressCaption: '',
    description: cashOrBank
      ? [
        { text: 'Invested ' },
        { amount: row.invested },
      ]
      : [
        { text: row.gain >= 0 ? '+' : '-' },
        { amount: Math.abs(row.gain) },
        {
          text: row.gainPct === null
            ? ' (Absolute return unavailable)'
            : ` (${row.gainPct > 0 ? '+' : ''}${row.gainPct.toFixed(1)}% Absolute return)`,
        },
      ],
    ...(completionLine ? { completionLine } : {}),
    ...(helperLines.length > 0 ? { helperLine: helperLines.join(' ') } : {}),
    statuses: (method === 'manual' || method === 'unitsPrice') && updateAge.stale
      ? [{ label: 'Stale value', tone: 'neutral' }]
      : [],
    headerAction: { id: 'entries', label: 'Entries' },
    actions: [
      ...(capabilities.entries ? [{ id: 'deposit' as const, label: 'Deposit' }] : []),
      { id: 'withdraw', label: 'Withdraw', disabled: !canWithdraw, accessibilityHint: canWithdraw ? undefined : 'Nothing to withdraw' },
      { id: 'update', label: method === 'unitsPrice' ? 'Update price' : 'Update value' },
    ],
  };
}

function holdingCompletionLine(holding: Holding): string | undefined {
  return holding.maturityDate ? `Maturity date: ${formatDate(holding.maturityDate)}` : undefined;
}

function formatPlanReturnSuffix(summary: PortfolioRow['returnSummary']): string {
  const annualized = summary?.annualizedLabel === 'XIRR'
    ? summary.xirr
    : summary?.cagr;
  if (summary?.annualizedLabel && annualized !== null && annualized !== undefined) {
    const pct = annualized * 100;
    return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}% ${summary.annualizedLabel}`;
  }
  if (summary?.absoluteReturnPct == null) return 'Return unavailable';
  const pct = summary.absoluteReturnPct;
  return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}% Absolute return`;
}
