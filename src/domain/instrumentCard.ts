import { holdingCapabilities } from './holdingCapabilities';
import { isCashOrBankHoldingType, type PortfolioRow } from './portfolio';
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
  statuses: InstrumentCardStatus[];
  headerAction: InstrumentCardAction;
  actions: InstrumentCardAction[];
};

export type InstrumentCardContext = {
  asOf: string;
  totalAssets: number;
};

export function buildInstrumentCardModel(row: PortfolioRow, _ctx: InstrumentCardContext): InstrumentCardModel {
  const holding = row.holding;
  if (!holding) {
    throw new Error(`Portfolio row "${row.id}" is missing its holding.`);
  }

  const categoryLabel = financialTypeLabel(holding.type, holding.customTypeName);
  const cashOrBank = isCashOrBankHoldingType(holding.type);
  const supportsReturns = holding.kind === 'plan'
    ? holdingCapabilities(holding.type).returns
    : !cashOrBank;

  const description: InstrumentCardTextSegment[] = !supportsReturns
    ? []
    : holding.kind === 'plan'
      ? [
        { text: row.gain >= 0 ? '+' : '-' },
        { amount: Math.abs(row.gain) },
        { text: ` (${formatPlanReturnSuffix(row.returnSummary)})` },
      ]
      : [
        { text: row.gain >= 0 ? '+' : '-' },
        { amount: Math.abs(row.gain) },
        {
          text: row.gainPct === null
            ? ' (Absolute return unavailable)'
            : ` (${row.gainPct > 0 ? '+' : ''}${row.gainPct.toFixed(1)}% Absolute return)`,
        },
      ];

  return {
    kind: holding.kind,
    name: holding.name,
    subtitle: [{ text: categoryLabel }],
    value: row.value,
    valueCaption: '',
    progressCaption: '',
    description,
    statuses: [],
    headerAction: { id: 'entries', label: 'Details' },
    actions: [],
  };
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
