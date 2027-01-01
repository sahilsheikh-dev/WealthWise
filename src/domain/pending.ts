import {
  budgetLineActual,
  budgetCarryForward,
  budgetIncomeDueDates,
  customBudgetCategories,
  budgetItemDueDates,
  effectiveMonthBudget,
  isItemDueInMonth,
  isIncomeDueInMonth,
  plannedIncomeOf,
  plannedForMonth,
} from './budget';
import { monthEndDate, normalizeMoney } from './cashFlow';
import { monthKey } from './dates';
import { investCategoryFor } from './links';
import { isInsuranceBudgetCategory, policyPremiumCategory } from './policyCategories';
import { policySchedule } from './policySchedule';
import { holdingCapabilities } from './holdingCapabilities';
import { liabilitySchedule, maturitySchedule, planSchedule } from './schedule';
import type { AppData, ISODate, Transaction } from './types';

export type PendingStatus = 'overdue' | 'due-today' | 'upcoming' | 'planned';

export type PendingSource =
  | { kind: 'plan'; parentId: string; slotId: string }
  | { kind: 'liability'; parentId: string; slotId: string; paymentKind: 'EMI' | 'Payment' }
  | { kind: 'policy'; parentId: string; slotId: string }
  | { kind: 'maturity'; parentId: string; slotId: string }
  | { kind: 'budget'; itemId?: string; category: string; type: 'expense' | 'invest'; month: string; holdingId?: string }
  | { kind: 'income'; incomeId: string };

export type PendingItem = {
  id: string;
  kind: 'due' | 'budget';
  title: string;
  category: string;
  amount: number;
  dueDate?: ISODate;
  carryForwardAmount?: number;
  status: PendingStatus;
  source: PendingSource;
  actionable: boolean;
};

type PendingScheduleCache = {
  plans: Map<string, ReturnType<typeof planSchedule>>;
  liabilities: Map<string, ReturnType<typeof liabilitySchedule>>;
  policies: Map<string, ReturnType<typeof policySchedule>>;
  customCategories: ReadonlySet<string> | null;
};

function validateMonth(month: string): void {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new RangeError(`Invalid month key: ${month}`);
  }
}

function dueStatus(dueDate: ISODate, month: string, today: ISODate): PendingStatus {
  if (month < monthKey(today) || dueDate < today) return 'overdue';
  if (dueDate === today) return 'due-today';
  return 'upcoming';
}

function compareItems(left: PendingItem, right: PendingItem): number {
  const order: Record<PendingStatus, number> = {
    overdue: 0,
    'due-today': 1,
    upcoming: 2,
    planned: 3,
  };
  return order[left.status] - order[right.status]
    || (left.dueDate ?? '').localeCompare(right.dueDate ?? '')
    || left.title.localeCompare(right.title)
    || left.id.localeCompare(right.id);
}

export function pendingItems(data: AppData, month: string, today: ISODate): PendingItem[] {
  return createPendingItemsReader(data, today)(month);
}

export function pendingItemsWithMaturities(data: AppData, month: string, today: ISODate): PendingItem[] {
  const items = pendingItems(data, month, today);
  for (const holding of data.holdings) {
    const row = maturitySchedule(holding, today).rows[0];
    if (!row || row.status === 'paid' || monthKey(row.dueDate) !== month) continue;
    items.push({
      id: `due:maturity:${holding.id}:${row.id}`,
      kind: 'due',
      title: `${holding.name} maturity`,
      category: 'Withdrawal',
      amount: row.amount,
      dueDate: row.dueDate,
      status: dueStatus(row.dueDate, month, today),
      source: { kind: 'maturity', parentId: holding.id, slotId: row.id },
      actionable: true,
    });
  }
  return items.sort(compareItems);
}

export function createPendingItemsReader(
  data: AppData,
  today: ISODate,
): (month: string) => PendingItem[] {
  const cache: PendingScheduleCache = {
    plans: new Map(),
    liabilities: new Map(),
    policies: new Map(),
    customCategories: null,
  };
  return (month) => pendingItemsWithCache(data, month, today, cache);
}

function pendingItemsWithCache(
  data: AppData,
  month: string,
  today: ISODate,
  cache: PendingScheduleCache,
): PendingItem[] {
  validateMonth(month);
  const items: PendingItem[] = [];
  const representedCategories = new Set<string>();
  const instrumentCategories = new Set<string>(
    data.holdings.map((holding) => investCategoryFor(holding.type)),
  );

  for (const holding of data.holdings) {
    if (holding.kind !== 'plan' || !holdingCapabilities(holding.type).recurring) continue;
    let schedule = cache.plans.get(holding.id);
    if (!schedule) {
      schedule = planSchedule(holding, today);
      cache.plans.set(holding.id, schedule);
    }
    const rows = schedule.rows;
    const firstUnpaid = rows.find((row) => row.status !== 'paid');
    const category = investCategoryFor(holding.type);
    for (const row of rows) {
      if (row.status === 'paid' || monthKey(row.dueDate) !== month) continue;
      representedCategories.add(category);
      items.push({
        id: `due:plan:${holding.id}:${row.id}`,
        kind: 'due',
        title: holding.name,
        category,
        amount: row.amount,
        dueDate: row.dueDate,
        status: dueStatus(row.dueDate, month, today),
        source: { kind: 'plan', parentId: holding.id, slotId: row.id },
        actionable: row.id === firstUnpaid?.id,
      });
    }
  }

  for (const liability of data.liabilities) {
    if (liability.kind === 'one-time' && liability.dueDate === null) continue;
    let schedule = cache.liabilities.get(liability.id);
    if (!schedule) {
      schedule = liabilitySchedule(liability, today);
      cache.liabilities.set(liability.id, schedule);
    }
    const rows = schedule.rows;
    const firstUnpaid = rows.find((row) => row.status !== 'paid');
    for (const row of rows) {
      if (row.status === 'paid' || monthKey(row.dueDate) !== month) continue;
      items.push({
        id: `due:liability:${liability.id}:${row.id}`,
        kind: 'due',
        title: liability.name,
        category: 'EMI',
        amount: row.amount,
        dueDate: row.dueDate,
        status: dueStatus(row.dueDate, month, today),
        source: {
          kind: 'liability',
          parentId: liability.id,
          slotId: row.id,
          paymentKind: liability.kind === 'recurring' ? 'EMI' : 'Payment',
        },
        actionable: row.id === firstUnpaid?.id,
      });
    }
  }

  for (const policy of data.policies) {
    if (policy.status !== 'active') continue;
    let schedule = cache.policies.get(policy.id);
    if (!schedule) {
      schedule = policySchedule(policy, today);
      cache.policies.set(policy.id, schedule);
    }
    const rows = schedule.rows;
    const firstUnpaid = rows.find((row) => row.status !== 'paid');
    const category = policyPremiumCategory(policy.kind);
    for (const row of rows) {
      if (row.status === 'paid' || monthKey(row.dueDate) !== month) continue;
      representedCategories.add(category);
      items.push({
        id: `due:policy:${policy.id}:${row.id}`,
        kind: 'due',
        title: policy.name,
        category,
        amount: row.amount,
        dueDate: row.dueDate,
        status: dueStatus(row.dueDate, month, today),
        source: { kind: 'policy', parentId: policy.id, slotId: row.id },
        actionable: row.id === firstUnpaid?.id,
      });
    }
  }

  const { budget, virtual } = effectiveMonthBudget(data, month, today);
  if (budget) {
    const activeIncomeIds = new Set(budget.incomes.map((income) => income.id));
    const earnedByIncomeSlot = new Map<string, number>();
    const earnedByIncomeId = new Map<string, number>();
    const earnedByCategory = new Map<string, number>();
    for (const transaction of data.transactions) {
      if (transaction.type !== 'income' || monthKey(transaction.date) !== month) continue;
      if (transaction.source?.kind === 'budget-income' && activeIncomeIds.has(transaction.source.parentId)) {
        earnedByIncomeSlot.set(
          transaction.source.entryId,
          normalizeMoney((earnedByIncomeSlot.get(transaction.source.entryId) ?? 0) + transaction.amount),
        );
        earnedByIncomeId.set(
          transaction.source.parentId,
          normalizeMoney((earnedByIncomeId.get(transaction.source.parentId) ?? 0) + transaction.amount),
        );
        continue;
      }
      earnedByCategory.set(
        transaction.category,
        (earnedByCategory.get(transaction.category) ?? 0) + transaction.amount,
      );
    }
    for (const income of budget.incomes) {
      if (!isIncomeDueInMonth(income, month)) continue;
      if (income.day === undefined && income.frequency !== 'once' && income.frequency !== 'yearly') continue;
      const dueDates = income.frequency === 'custom'
        ? budgetIncomeDueDates(income, month)
        : [dueDateForLine(month, income.day)];
      const incomeKey = income.name.trim();
      let earnedForIncome = earnedByIncomeId.get(income.id) ?? 0;
      let earnedFromCategory = earnedByCategory.get(incomeKey) ?? 0;
      for (const [index, dueDate] of dueDates.entries()) {
        if (dueDate === undefined && income.frequency !== 'once' && income.frequency !== 'yearly') continue;
        const slotId = income.frequency === 'custom'
          ? `income:${month}:${income.id}:${dueDate ?? index}`
          : `income:${month}:${income.id}`;
        const slotEarned = Math.min(earnedByIncomeSlot.get(slotId) ?? 0, earnedForIncome);
        const appliedSlot = Math.min(slotEarned, income.amount);
        if (appliedSlot > 0) {
          earnedByIncomeSlot.set(slotId, normalizeMoney((earnedByIncomeSlot.get(slotId) ?? 0) - appliedSlot));
          earnedForIncome = normalizeMoney(earnedForIncome - appliedSlot);
        }
        const appliedIncome = Math.min(earnedForIncome, Math.max(0, income.amount - appliedSlot));
        if (appliedIncome > 0) {
          earnedForIncome = normalizeMoney(earnedForIncome - appliedIncome);
        }
        const appliedCategory = Math.min(
          earnedFromCategory,
          Math.max(0, income.amount - appliedSlot - appliedIncome),
        );
        if (appliedCategory > 0) {
          earnedFromCategory = normalizeMoney(earnedFromCategory - appliedCategory);
        }
        const remaining = Math.max(0, income.amount - appliedSlot - appliedIncome - appliedCategory);
        if (remaining === 0) continue;
        items.push({
          id: slotId,
          kind: 'due',
          title: income.name,
          category: income.name.trim(),
          amount: remaining,
          ...(dueDate === undefined ? {} : { dueDate }),
          status: dueDate === undefined ? 'planned' : dueStatus(dueDate, month, today),
          source: { kind: 'income', incomeId: income.id },
          actionable: true,
        });
      }
      earnedByIncomeId.set(income.id, earnedForIncome);
      earnedByCategory.set(income.name.trim(), earnedFromCategory);
    }
    for (const item of budget.items) {
      const planItem = data.budgetPlan?.items.find((candidate) =>
        candidate.id === item.id || candidate.name === item.name);
      const holdingId = item.holdingId ?? planItem?.holdingId;
      const section = budget.sections.find((row) => row.id === item.sectionId);
      const manualInsurance = section?.system === 'insurance';
      if (item.name === 'EMI' || (isInsuranceBudgetCategory(item.name) && !manualInsurance)) continue;
      if (section?.system && !manualInsurance) continue;
      const type = section?.type === 'invest' ? 'invest' : 'expense';
      const category = item.name;
      const linkedManualHolding = holdingId !== undefined
        && data.holdings.some((holding) => holding.id === holdingId && holding.kind === 'manual');
      if (!linkedManualHolding
        && (instrumentCategories.has(category) || representedCategories.has(category))) continue;
      const plannedValue = plannedForMonth(
        item.frequency === 'custom' || virtual ? item : { ...item, frequency: 'monthly' },
        month,
      );
      const planned = item.mode === 'amount'
        ? plannedValue
        : Math.round(plannedValue * plannedIncomeOf(budget, month) / 100);
      const carry = item.carryForward === true
        ? budgetCarryForward(data, item.id, month)
        : undefined;
      const carriedForward = carry?.carriedForward ?? 0;
      const actual = carry?.actual ?? budgetLineActual(data, month, category, {
        excludePolicyPayments: true,
        customCategories: cache.customCategories ??= customBudgetCategories(data),
        budgetItemId: item.id,
      });
      const dueDates = item.frequency === 'custom'
        ? budgetItemDueDates(item, month)
        : isItemDueInMonth(item, month) ? [dueDateForLine(month, item.dueDay)] : [];
      const occurrenceCount = dueDates.length;
      if (occurrenceCount === 0) {
        const remaining = carry?.remaining ?? 0;
        if (remaining > 0) {
          items.push({
            id: `budget:${month}:${item.id}`,
            kind: 'budget',
            title: category,
            category,
            amount: remaining,
            ...(carriedForward > 0 ? { carryForwardAmount: carriedForward } : {}),
            status: 'planned',
            source: {
              kind: 'budget',
              itemId: item.id,
              category,
              type,
              month,
              ...(holdingId === undefined ? {} : { holdingId }),
            },
            actionable: true,
          });
        }
        continue;
      }
      const regularAmount = occurrenceCount > 0
        ? normalizeMoney(planned / occurrenceCount)
        : 0;
      let actualRemaining = actual;
      dueDates.forEach((dueDate, index) => {
        const occurrencePlanned = index === occurrenceCount - 1
          ? normalizeMoney(planned - regularAmount * index)
          : regularAmount;
        const occurrenceAvailable = normalizeMoney(
          occurrencePlanned + (index === 0 ? carriedForward : 0),
        );
        const appliedActual = Math.min(actualRemaining, occurrenceAvailable);
        actualRemaining = normalizeMoney(actualRemaining - appliedActual);
        const remaining = normalizeMoney(Math.max(0, occurrenceAvailable - appliedActual));
        if (remaining === 0) return;
        items.push({
          id: `budget:${month}:${item.id}${dueDate === undefined ? '' : `:${dueDate}`}`,
          kind: 'budget',
          title: category,
          category,
          amount: remaining,
          ...(index === 0 && carriedForward > 0 ? { carryForwardAmount: carriedForward } : {}),
          ...(dueDate === undefined ? {} : { dueDate }),
          status: dueDate === undefined ? 'planned' : dueStatus(dueDate, month, today),
          source: {
            kind: 'budget',
            itemId: item.id,
            category,
            type,
            month,
            ...(holdingId === undefined ? {} : { holdingId }),
          },
          actionable: true,
        });
      });
    }
  }

  return items.sort(compareItems);
}

function dueDateForLine(month: string, dueDay: number | undefined): ISODate | undefined {
  if (dueDay === undefined) return undefined;
  const lastDay = Number(monthEndDate(month).slice(8, 10));
  return `${month}-${String(Math.min(dueDay, lastDay)).padStart(2, '0')}`;
}

export function pendingTransactionType(item: PendingItem): Transaction['type'] {
  if (item.source.kind === 'income') return 'income';
  if (item.source.kind === 'maturity') return 'income';
  if (item.source.kind === 'plan') return 'invest';
  if (item.source.kind === 'liability' || item.source.kind === 'policy') return 'expense';
  return item.source.type;
}

export function pendingActionLabel(type: Transaction['type']): 'Paid' | 'Received' | 'Invested' {
  if (type === 'income') return 'Received';
  return type === 'invest' ? 'Invested' : 'Paid';
}

export function pendingNotActionLabel(type: Transaction['type']): 'Not paid' | 'Not received' | 'Not invested' {
  const actionLabel = pendingActionLabel(type);
  if (actionLabel === 'Received') return 'Not received';
  return actionLabel === 'Invested' ? 'Not invested' : 'Not paid';
}
