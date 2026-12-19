import { NotFoundError } from './actions';
import { holdingCapabilities } from './holdingCapabilities';
import { snapshotAdjustmentForEntry, syncHoldingTransactions } from './investmentActions';
import { planVisibleSlots } from './schedule';
import { matchEntriesFIFO } from './slots';
import type { AppData, PlanHolding } from './types';

export type AddPlanInput = Omit<PlanHolding, 'id' | 'kind' | 'logs'>;
export type PlanPatch = Partial<AddPlanInput>;
export type PlanUpdateScope = 'all' | 'future';
function getPlan(data: AppData, id: string): PlanHolding {
  const plan = data.holdings.find((holding) => holding.id === id);
  if (!plan || plan.kind !== 'plan') throw new NotFoundError('Plan', id);
  return plan;
}

function assertPlanInvariants(plan: Pick<PlanHolding, 'startDate' | 'trackFrom' | 'actualValue' | 'actualValueDate'>) {
  if (plan.trackFrom < plan.startDate) throw new Error("Tracking can't start before the plan");
  if ((plan.actualValue === null) !== (plan.actualValueDate === null)) {
    throw new Error('Actual value and snapshot date must both be set or both be null');
  }
}

export function addPlan(data: AppData, input: AddPlanInput, newId: () => string): AppData {
  if (!holdingCapabilities(input.type).recurring) {
    throw new Error(`${input.type} does not support a recurring deposit schedule.`);
  }
  const plan: PlanHolding = { ...input, id: newId(), kind: 'plan', logs: [] };
  assertPlanInvariants(plan);
  return { ...data, holdings: [...data.holdings, plan] };
}

export function updatePlan(
  data: AppData,
  id: string,
  patch: PlanPatch,
  scope: PlanUpdateScope = 'future',
): AppData {
  const current = getPlan(data, id);
  const updatedBase: PlanHolding = { ...current, ...patch };
  if (!holdingCapabilities(updatedBase.type).recurring) {
    throw new Error(`${updatedBase.type} does not support a recurring deposit schedule.`);
  }
  assertPlanInvariants(updatedBase);

  if (scope !== 'all') {
    const transactions = syncHoldingTransactions(data.transactions, current, updatedBase);
    return {
      ...data,
      holdings: data.holdings.map((holding) => holding.id === id ? updatedBase : holding),
      transactions,
    };
  }

  const visibleSlots = planVisibleSlots(updatedBase);
  const deposits = current.logs.filter((entry) => entry.kind === 'Deposit' && entry.date >= updatedBase.trackFrom);
  const matches = matchEntriesFIFO(visibleSlots, deposits);
  const matchedAmountByEntryId = new Map<string, number>();
  for (const slot of visibleSlots) {
    const entry = matches.get(slot.index);
    if (entry) matchedAmountByEntryId.set(entry.id, slot.amount);
  }

  let adjustmentDelta = 0;
  const updatedLogs = current.logs.map((entry) => {
    const nextAmount = matchedAmountByEntryId.get(entry.id);
    if (nextAmount === undefined || nextAmount === entry.amount) return entry;
    const prevAdj = entry.snapshotAdjustment ?? snapshotAdjustmentForEntry(current, entry);
    const { snapshotAdjustment: _snapshotAdjustment, ...entryBase } = entry;
    const nextEntryBase = { ...entryBase, amount: nextAmount };
    const nextAdj = snapshotAdjustmentForEntry(updatedBase, nextEntryBase);
    adjustmentDelta += (nextAdj ?? 0) - (prevAdj ?? 0);
    return {
      ...nextEntryBase,
      ...(nextAdj === undefined ? {} : { snapshotAdjustment: nextAdj }),
    };
  });

  const shouldAdjustActualValue = updatedBase.actualValue !== null
    && adjustmentDelta !== 0
    && (patch.actualValue === undefined || patch.actualValue === current.actualValue);
  const updated: PlanHolding = {
    ...updatedBase,
    ...(shouldAdjustActualValue && updatedBase.actualValue !== null
      ? { actualValue: Math.max(0, updatedBase.actualValue + adjustmentDelta) }
      : {}),
    logs: updatedLogs,
  };

  const updatedTransactions = data.transactions.map((transaction) => {
    if (transaction.source?.kind !== 'holding-entry' || transaction.source.parentId !== id) return transaction;
    const nextAmount = matchedAmountByEntryId.get(transaction.source.entryId);
    return nextAmount === undefined ? transaction : { ...transaction, amount: nextAmount };
  });
  const transactions = syncHoldingTransactions(updatedTransactions, current, updated);
  return {
    ...data,
    holdings: data.holdings.map((holding) => holding.id === id ? updated : holding),
    transactions,
  };
}

export function stopPlan(data: AppData, id: string, stopDate: string, _today: string): AppData {
  const current = getPlan(data, id);
  const lastPaidDate = current.logs
    .filter((entry) => entry.kind === 'Deposit')
    .reduce((latest: string | null, entry) => !latest || entry.date > latest ? entry.date : latest, null);
  if (lastPaidDate && stopDate < lastPaidDate) {
    throw new Error('Stop date cannot be before the last paid entry');
  }
  return updatePlan(data, id, { stopDate });
}

export function resumePlan(data: AppData, id: string): AppData {
  const current = getPlan(data, id);
  const updated = { ...current };
  delete updated.stopDate;
  assertPlanInvariants(updated);
  const transactions = syncHoldingTransactions(data.transactions, current, updated);
  return {
    ...data,
    holdings: data.holdings.map((holding) => holding.id === id ? updated : holding),
    transactions,
  };
}

export function deletePlan(
  data: AppData,
  id: string,
  options: { linkedTransactions: 'delete' | 'keep' },
): AppData {
  const plan = getPlan(data, id);
  const entryIds = new Set(plan.logs.map(({ id: entryId }) => entryId));
  const transactions = options.linkedTransactions === 'delete'
    ? data.transactions.filter((transaction) =>
      !(transaction.source?.kind === 'holding-entry' && transaction.source.parentId === id && entryIds.has(transaction.source.entryId)),
    )
    : data.transactions.map((transaction) => {
      if (transaction.source?.kind !== 'holding-entry' || transaction.source.parentId !== id) return transaction;
      const { source: _source, ...ordinary } = transaction;
      return ordinary;
    });
  return {
    ...data,
    holdings: data.holdings.filter((holding) => holding.id !== id),
    goals: data.goals.map((goal) => ({
      ...goal,
      links: goal.links.filter((link) => link.instrumentId !== id),
    })),
    efBucketLinks: Object.fromEntries(
      Object.entries(data.efBucketLinks).map(([bucketId, holdingIds]) => [
        bucketId,
        holdingIds.filter((holdingId) => holdingId !== id),
      ]),
    ),
    transactions,
  };
}
