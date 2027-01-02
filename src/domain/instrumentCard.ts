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
  gainTone: 'ok' | 'err' | 'neutral';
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
  const netInvested = row.invested;
  const gain = cashOrBank ? 0 : row.value - netInvested;
  const hasValidReturn = !cashOrBank && netInvested > 0 && gain !== 0;
  const gainPct = hasValidReturn ? (gain / netInvested) * 100 : 0;

  const description: InstrumentCardTextSegment[] = !hasValidReturn
    ? [{ text: '₹0.00 (+0.00%)' }]
    : [
      { text: gain > 0 ? '+' : '-' },
      { amount: Math.abs(gain) },
      { text: ` (${gainPct > 0 ? '+' : ''}${gainPct.toFixed(2)}%)` },
    ];
  const gainTone: InstrumentCardModel['gainTone'] = !hasValidReturn
    ? 'neutral'
    : gain > 0
      ? 'ok'
      : 'err';

  return {
    kind: holding.kind,
    name: holding.name,
    subtitle: [{ text: categoryLabel }],
    value: row.value,
    valueCaption: '',
    progressCaption: '',
    description,
    gainTone,
    statuses: [],
    headerAction: { id: 'entries', label: 'Details' },
    actions: [],
  };
}
