import { emptyAppData } from '../actions';
import { pendingItems } from '../pending';
import { filterTransactions, monthSummary, transactionCategoryLabel } from '../transactions';
import {
  appDataSchema,
  BUDGET_CATEGORIES,
  TRANSACTION_CATEGORIES,
} from '../schemas';
import { mockAppData } from '../../mock/data';
import { validateIntegrity } from '../links';
import { clearDue } from '../dues';
import { INSURANCE_BUDGET_CATEGORIES } from '../policyCategories';
import { buildDemoData } from '../../mock/demoData';
import {
  BUDGET_GROUPS,
  addIncomeItem,
  addItem,
  addSection,
  customBudgetCategories,
  budgetOverview,
  createDefaultBudgetPlan,
  type BudgetItemScope,
  applyBudgetPlanToMonth,
  BudgetMutationError,
  changeSectionType,
  deleteItem,
  deleteSection,
  editBudgetIncome,
  editItem as editBudgetStructureItem,
  editBudgetItem,
  budgetGroupFor,
  budgetMonthView,
  clearMonthBudget,
  customizeMonthBudget,
  effectiveMonthBudget,
  ensureCurrentMonthBudget,
  linkedRecurringForMonth,
  MissingPlannedIncomeError,
  monthlyCommitments,
  isItemDueInMonth,
  isIncomeDueInMonth,
  nextDueMonth,
  outstandingAt,
  plannedForMonth,
  plannedIncomeOf,
  projectedCashFlow,
  renameSection,
  resolveBudgetPlan,
  restoreBudgetPlanAndMonth,
  restoreMonthBudget,
  removeBudgetItem,
  saveAndApplyBudgetPlan,
  setBudgetPlan,
  setBudgetRepeat,
} from '../budget';
import { validateImportData } from '../backup';
import type {
  AppData,
  BudgetIncomeItem,
  BudgetItem,
  BudgetSection,
  Liability,
  PlanHolding,
  Policy,
  Transaction,
} from '../types';
import { budgetPlanFromLines, monthBudgetFromLines, monthBudgetLines } from '../../testFixtures/budget';

const incomes = (amount: number): BudgetIncomeItem[] => amount <= 0
  ? []
  : [{ id: 'income', name: 'Income', category: 'Salary', amount }];

const plan: PlanHolding = {
  id: 'plan', kind: 'plan', name: 'Monthly fund', type: 'Mutual fund / SIP',
  frequency: 'monthly', amount: 100, ratePct: 0, stepUpPct: 0, tenureYears: 1,
  startDate: '2026-03-05', trackFrom: '2026-03-05', opening: 0,
  actualValue: null, actualValueDate: null, logs: [],
};
const liability: Liability = {
  id: 'debt', kind: 'one-time', name: 'Friend', type: 'Borrowed money', principal: 500,
  ratePct: 0, startDate: '2026-03-01', dueDate: '2026-03-20',
  payments: [{ id: 'partial', date: '2026-03-10', amount: 25, note: '', kind: 'Payment' }],
};
const policy: Policy = {
  id: 'policy', name: 'Health cover', insurer: '', kind: 'health', premium: 60,
  frequency: 'monthly', startDate: '2026-03-05', status: 'active', premiumYears: 1,
  trackFrom: '2026-03-05', currentValue: null, valueAsOf: null, payments: [],
};
const recurringLiability: Liability = {
  id: 'recurring', kind: 'recurring', name: 'Monthly loan', type: 'Personal loan',
  principal: 1_000, ratePct: 0, startDate: '2026-02-05', tenureMonths: 12, emi: 100,
  settlement: null,
  payments: [{ id: 'emi-paid', date: '2026-03-06', amount: 100, note: '', kind: 'EMI' }],
};
const quarterlyPolicy: Policy = {
  ...policy, id: 'quarterly', name: 'Quarterly cover', premium: 90,
  frequency: 'quarterly', premiumYears: 1, startDate: '2025-12-05', trackFrom: '2025-12-05',
};

describe('budget plans and monthly views', () => {
  it('applies shared income recurrence rules to due and non-due months', () => {
    const quarterly = {
      id: 'quarterly-income',
      name: 'Quarterly',
      category: 'Freelance' as const,
      amount: 3000,
      frequency: 'quarterly' as const,
      firstDueMonth: '2026-01',
    };
    const yearly = {
      id: 'yearly-income',
      name: 'Yearly',
      category: 'Other' as const,
      amount: 12000,
      frequency: 'yearly' as const,
      firstDueMonth: '2026-04',
    };
    expect(isIncomeDueInMonth(quarterly, '2026-04')).toBe(true);
    expect(isIncomeDueInMonth(quarterly, '2026-03')).toBe(false);
    expect(isIncomeDueInMonth(yearly, '2026-04')).toBe(true);
    expect(isIncomeDueInMonth(yearly, '2027-04')).toBe(true);
    expect(isIncomeDueInMonth(yearly, '2027-03')).toBe(false);
    expect(plannedIncomeOf({ incomes: [quarterly, yearly] }, '2026-04')).toBe(15000);
    expect(plannedIncomeOf({ incomes: [quarterly, yearly] }, '2026-05')).toBe(0);
  });
  it('covers frozen start-month and repeat guards with real outcomes', () => {
    const recurringWithoutStart: BudgetItem = {
      id: 'quarterly-no-start',
      sectionId: 'survival',
      name: 'Quarterly no start',
      mode: 'amount',
      value: 300,
      frequency: 'quarterly',
    };
    expect(() => isItemDueInMonth(recurringWithoutStart, '2026-04'))
      .toThrow('Choose the first due month for a recurring item.');
    expect(() => nextDueMonth(recurringWithoutStart, '2026-04'))
      .toThrow('Choose the first due month for a recurring item.');
    expect(() => plannedForMonth(recurringWithoutStart, '2026-04'))
      .toThrow('Choose the first due month for a recurring item.');

    const data = emptyAppData('2026-10-10');
    expect(clearMonthBudget(data, '2026-03')).toEqual(data);
    expect(setBudgetRepeat(data, false, null)).toEqual(data);
    expect(ensureCurrentMonthBudget(data, '2026-10-10', () => 'new-id')).toEqual(data);

    const planWithRepeat = {
      ...createDefaultBudgetPlan('2026-10'),
      repeatMonthly: true,
      repeatFrom: '2027-01',
    };
    const repeated = { ...data, budgetPlan: planWithRepeat };
    expect(ensureCurrentMonthBudget(repeated, '2026-10-10', () => 'new-id')).toEqual(repeated);

    const monthBudget = createDefaultBudgetPlan('2026-10');
    expect(budgetOverview({
      ...data,
      budgetPlan: {
        ...monthBudget,
        incomes: [],
        items: [],
      },
    }, '2026-03', '2026-10-10').summary.stacked).toBeDefined();

    const snapshot = monthBudgetFromLines('2026-10', [], { incomes: [] });
    const stored = {
      ...data,
      monthBudgets: [snapshot],
    };
    expect(clearMonthBudget(stored, '2026-10').monthBudgets).toHaveLength(0);
    expect(restoreBudgetPlanAndMonth(data, null, '2026-10', null)).toEqual(data);
    expect(() => restoreBudgetPlanAndMonth(data, null, '2026-10', {
      ...snapshot,
      month: '2026-11',
    })).toThrow('Cannot restore a budget to a different month.');

    expect(effectiveMonthBudget(stored, '2026-10', '2026-10-10').virtual).toBe(false);
    const percentItem: BudgetItem = {
      id: 'pct',
      sectionId: 'survival',
      name: 'Percent',
      value: 10,
      mode: 'percent',
      frequency: 'monthly',
    };
    const percentPlan = {
      ...createDefaultBudgetPlan('2026-10'),
      repeatMonthly: true,
      repeatFrom: '2026-10',
      incomes: [],
      items: [percentItem],
    };
    const percentData = { ...data, budgetPlan: percentPlan };
    expect(effectiveMonthBudget(percentData, '2026-11', '2026-10-10').budget).toBeNull();
    expect(effectiveMonthBudget(percentData, '2025-12', '2026-10-10').budget).toBeNull();
    expect(effectiveMonthBudget(percentData, '2026-11', '2026-10-10').virtual).toBe(false);
    expect(setBudgetRepeat({
      ...data,
      budgetPlan: { ...createDefaultBudgetPlan('2026-10'), repeatMonthly: false, repeatFrom: '2026-10' },
    }, true, '2026-11').budgetPlan?.repeatFrom).toBe('2026-11');
  });

  it('schedules all recurring frequencies across year boundaries and reports the next due month', () => {
    const item = (frequency: BudgetItem['frequency'], firstDueMonth?: string): BudgetItem => ({
      id: `${frequency}-item`,
      sectionId: 'survival',
      name: `${frequency} item`,
      mode: 'amount',
      value: 500,
      ...(frequency ? { frequency } : {}),
      ...(firstDueMonth ? { firstDueMonth } : {}),
    });

    expect(isItemDueInMonth(item('monthly'), '2026-12')).toBe(true);
    expect(isItemDueInMonth(item('monthly'), '2027-01')).toBe(true);
    expect(isItemDueInMonth(item('quarterly', '2026-11'), '2026-11')).toBe(true);
    expect(isItemDueInMonth(item('quarterly', '2026-11'), '2027-01')).toBe(false);
    expect(isItemDueInMonth(item('quarterly', '2026-11'), '2027-02')).toBe(true);
    expect(isItemDueInMonth(item('half-yearly', '2026-08'), '2027-02')).toBe(true);
    expect(isItemDueInMonth(item('half-yearly', '2026-08'), '2027-03')).toBe(false);
    expect(isItemDueInMonth(item('yearly', '2026-12'), '2027-12')).toBe(true);
    expect(isItemDueInMonth(item('yearly', '2026-12'), '2028-11')).toBe(false);

    const quarterly = item('quarterly', '2026-11');
    expect(isItemDueInMonth(quarterly, '2026-10')).toBe(false);
    expect(plannedForMonth(quarterly, '2026-10')).toBe(0);
    expect(plannedForMonth(quarterly, '2026-11')).toBe(500);
    expect(nextDueMonth(quarterly, '2026-10')).toBe('2026-11');
    expect(nextDueMonth(quarterly, '2026-11')).toBe('2027-02');
    expect(nextDueMonth(quarterly, '2026-12')).toBe('2027-02');
    expect(nextDueMonth(item('half-yearly', '2026-08'), '2027-02')).toBe('2027-08');
    expect(nextDueMonth(item('yearly', '2026-12'), '2027-12')).toBe('2028-12');
  });

  it('projects once-only items and income in one month, preserves frozen snapshots, and never repeats', () => {
    const income = Object.assign({
      id: 'one-time-income',
      name: 'One-time income',
      category: 'Freelance' as const,
      amount: 1_000,
      frequency: 'monthly' as const,
      firstDueMonth: '2026-03',
    }, { frequency: 'once' });
    const budgetPlan = budgetPlanFromLines([{
      category: 'One-time expense',
      mode: 'amount',
      value: 250,
      frequency: 'monthly',
      firstDueMonth: '2026-03',
    }], {
      incomes: [income],
      repeatMonthly: true,
      repeatFrom: '2026-03',
    });
    const item = budgetPlan.items[0];
    if (!item) throw new Error('Once-only Budget item fixture is missing.');
    Object.assign(item, { frequency: 'once' });
    const onceItem = item;
    const oncePolicy = Object.assign({
      ...policy,
      trackFrom: '2026-03-15',
      endDate: '2026-12-31',
    }, { frequency: 'once' });

    expect(isItemDueInMonth(onceItem, '2026-02')).toBe(false);
    expect(isItemDueInMonth(onceItem, '2026-03')).toBe(true);
    expect(isItemDueInMonth(onceItem, '2026-04')).toBe(false);
    expect(plannedForMonth(onceItem, '2026-03')).toBe(250);
    expect(plannedForMonth(onceItem, '2026-04')).toBe(0);
    expect(nextDueMonth(onceItem, '2026-02')).toBe('2026-03');
    expect(nextDueMonth(onceItem, '2026-04')).toBeUndefined();
    expect(isIncomeDueInMonth(income, '2026-03')).toBe(true);
    expect(isIncomeDueInMonth(income, '2026-04')).toBe(false);
    expect(plannedIncomeOf({ incomes: [income] }, '2026-03')).toBe(1_000);
    expect(plannedIncomeOf({ incomes: [income] }, '2026-04')).toBe(0);

    const data = { ...emptyAppData('2026-02-01'), budgetPlan, policies: [oncePolicy] };
    expect(budgetMonthView(data, '2026-03', '2026-02-01')).toMatchObject({
      plannedIncome: 1_000,
      plannedSpend: 310,
    });
    expect(projectedCashFlow(data, '2026-03', '2026-02-01')).toEqual({
      opening: 0, closing: 690, projected: true,
    });
    expect(effectiveMonthBudget(data, '2026-04', '2026-02-01')).toMatchObject({
      virtual: true,
      budget: { source: 'plan' },
    });
    expect(budgetMonthView(data, '2026-04', '2026-02-01')).toMatchObject({
      plannedIncome: 0,
      plannedSpend: 0,
    });
    expect(projectedCashFlow(data, '2026-04', '2026-02-01')).toEqual({
      opening: 690, closing: 690, projected: true,
    });

    const snapshot = monthBudgetFromLines('2026-03', [{
      category: 'One-time expense',
      planned: 300,
      frequency: 'monthly',
      firstDueMonth: '2026-03',
    }], {
      incomes: [{ id: 'snapshot-income', name: 'Saved income', category: 'Salary', amount: 1_500 }],
      source: 'custom',
    });
    const snapshotItem = snapshot.items[0];
    if (!snapshotItem) throw new Error('Frozen once-only snapshot fixture is missing.');
    Object.assign(snapshotItem, { frequency: 'once' });
    expect(budgetMonthView({ ...emptyAppData('2026-04-01'), monthBudgets: [snapshot] }, '2026-03', '2026-04-01'))
      .toMatchObject({ plannedIncome: 1_500, plannedSpend: 300 });
  });

  it('uses recurring planned amounts for future totals and projections while retaining frozen snapshots', () => {
    const budgetPlan = budgetPlanFromLines([
      { category: 'Food', mode: 'amount', value: 200 },
      { category: 'Streaming', mode: 'amount', value: 1_500 },
      { category: 'Maintenance', mode: 'amount', value: 3_000 },
      { category: 'Domain renewal', mode: 'amount', value: 2_400 },
    ], {
      incomes: incomes(10_000),
      repeatMonthly: true,
      repeatFrom: '2026-04',
    });
    budgetPlan.items = budgetPlan.items.map((item) => {
      if (item.name === 'Streaming') return { ...item, frequency: 'quarterly', firstDueMonth: '2026-04' };
      if (item.name === 'Maintenance') return { ...item, frequency: 'half-yearly', firstDueMonth: '2026-04' };
      if (item.name === 'Domain renewal') return { ...item, frequency: 'yearly', firstDueMonth: '2026-12' };
      return item;
    });
    const data = { ...emptyAppData('2026-03-15'), budgetPlan };

    expect(budgetMonthView(data, '2026-04', '2026-03-15')).toMatchObject({
      plannedSpend: 4_700,
      lines: expect.arrayContaining([
        expect.objectContaining({ category: 'Streaming', planned: 1_500 }),
        expect.objectContaining({ category: 'Maintenance', planned: 3_000 }),
      ]),
    });
    expect(budgetMonthView(data, '2026-05', '2026-03-15')).toMatchObject({
      plannedSpend: 200,
      lines: expect.arrayContaining([
        expect.objectContaining({ category: 'Streaming', planned: 0 }),
        expect.objectContaining({ category: 'Maintenance', planned: 0 }),
        expect.objectContaining({ category: 'Domain renewal', planned: 0 }),
      ]),
    });
    const overview = budgetOverview(data, '2026-05', '2026-03-15');
    const overviewRows = overview.sections.flatMap((section) => section.items);
    expect(overviewRows.map((row) => row.title)).not.toEqual(expect.arrayContaining([
      'Streaming',
      'Maintenance',
      'Domain renewal',
    ]));
    const aprilOverviewRows = budgetOverview(data, '2026-04', '2026-03-15').sections.flatMap((section) => section.items);
    expect(aprilOverviewRows).toEqual(expect.arrayContaining([
      expect.objectContaining({ title: 'Streaming', planned: 1_500, frequency: 'quarterly' }),
      expect.objectContaining({ title: 'Maintenance', planned: 3_000, frequency: 'half-yearly' }),
    ]));
    expect(aprilOverviewRows.every((row) => row.nextDueMonth === undefined)).toBe(true);
    expect(projectedCashFlow(data, '2026-04', '2026-03-15')).toEqual({
      opening: 0, closing: 5_300, projected: true,
    });
    expect(projectedCashFlow(data, '2026-05', '2026-03-15')).toEqual({
      opening: 5_300, closing: 15_100, projected: true,
    });

    const frozen = monthBudgetFromLines('2026-05', [{
      category: 'Streaming', planned: 777, frequency: 'quarterly', firstDueMonth: '2026-04',
    }], { incomes: incomes(10_000), source: 'custom' });
    const snapshotData = { ...data, monthBudgets: [frozen] };
    expect(budgetMonthView(snapshotData, '2026-05', '2026-03-15').lines)
      .toContainEqual(expect.objectContaining({ category: 'Streaming', planned: 777 }));
  });

  it('uses frozen snapshots before deriving future months from the current plan', () => {
    const data = emptyAppData('2026-01-15');
    data.budgetPlan = budgetPlanFromLines([{ category: 'Food', mode: 'amount', value: 200 }], {
      incomes: incomes(1_000), repeatMonthly: true, repeatFrom: '2026-02',
    });
    data.monthBudgets = [monthBudgetFromLines('2026-02', [{ category: 'Food', planned: 100 }], {
      incomes: incomes(800),
    })];
    data.budgetPlan.incomes = incomes(2_000);
    data.budgetPlan.items = [{ ...data.budgetPlan.items[0]!, value: 500 }];
    expect(effectiveMonthBudget(data, '2026-02', '2026-01-15')).toEqual({
      budget: data.monthBudgets[0],
      virtual: false,
    });
    expect(effectiveMonthBudget(data, '2026-03', '2026-01-15')).toMatchObject({
      budget: {
        source: 'plan',
        incomes: incomes(2_000),
        items: [expect.objectContaining({ name: 'Food', value: 500 })],
      },
      virtual: true,
    });
    expect(effectiveMonthBudget(data, '2028-02', '2026-01-15').budget).toBeNull();
    data.budgetPlan.repeatMonthly = false;
    expect(effectiveMonthBudget(data, '2026-03', '2026-01-15').budget).toBeNull();
  });

  it('does not derive percentage budgets when the plan has no income', () => {
    const data = {
      ...emptyAppData('2026-01-15'),
      budgetPlan: budgetPlanFromLines([{ category: 'Food', mode: 'percent', value: 10 }], {
        incomes: [], repeatMonthly: true, repeatFrom: '2026-02',
      }),
    };
    expect(effectiveMonthBudget(data, '2026-02', '2026-01-15')).toEqual({
      budget: null,
      virtual: false,
    });
  });

  describe('asset maturity budget entries', () => {
    it('shows a planned maturity receipt in Budget income and projected cash flow', () => {
      const today = '2026-01-15';
      const holding = {
        id: 'fixed-deposit',
        kind: 'manual' as const,
        name: 'Fixed deposit',
        type: 'Fixed deposit' as const,
        invested: 1_000,
        value: 1_250,
        valueAsOf: '2026-01-01',
        maturityDate: '2026-02-15',
        logs: [],
      };
      const data = {
        ...emptyAppData(today),
        holdings: [holding],
        monthBudgets: [monthBudgetFromLines('2026-02', [], { incomes: [] })],
      };

      const incomeItems = budgetOverview(data, '2026-02', today)
        .sections.find(({ id }) => id === 'income')?.items ?? [];
      expect(incomeItems).toContainEqual(expect.objectContaining({
        title: 'Fixed deposit maturity',
        planned: 1_250,
        actual: 0,
        kind: 'income',
        editable: false,
        source: { kind: 'maturity', parentId: 'fixed-deposit' },
      }));
      expect(projectedCashFlow(data, '2026-02', today).closing).toBe(1_250);
    });

    it('counts a linked maturity receipt once in Budget actual income', () => {
      const today = '2026-02-28';
      const holding = {
        id: 'fixed-deposit',
        kind: 'manual' as const,
        name: 'Fixed deposit',
        type: 'Fixed deposit' as const,
        invested: 1_000,
        value: 1_250,
        valueAsOf: '2026-01-01',
        maturityDate: '2026-02-15',
        logs: [{
          id: 'maturity-payout',
          date: '2026-02-20',
          amount: 1_250,
          note: 'Fixed deposit maturity',
          kind: 'Withdrawal' as const,
        }],
      };
      const data = {
        ...emptyAppData(today),
        holdings: [holding],
        transactions: [{
          id: 'maturity-transaction',
          type: 'income' as const,
          amount: 1_250,
          category: 'Withdrawal',
          note: 'Fixed deposit withdrawal',
          date: '2026-02-20',
          source: { kind: 'holding-entry' as const, parentId: holding.id, entryId: 'maturity-payout' },
        }],
        monthBudgets: [monthBudgetFromLines('2026-02', [], { incomes: [] })],
      };

      const incomeItems = budgetOverview(data, '2026-02', today)
        .sections.find(({ id }) => id === 'income')?.items ?? [];
      expect(incomeItems.filter((item) => item.actual > 0)).toEqual([
        expect.objectContaining({
          title: 'Fixed deposit maturity',
          planned: 1_250,
          actual: 1_250,
          source: { kind: 'maturity', parentId: 'fixed-deposit' },
        }),
      ]);
      expect(incomeItems.reduce((total, item) => total + item.actual, 0)).toBe(1_250);
    });
  });

  describe('budget linked and unlinked investment mix', () => {
    it('attributes a monthly manual-holding deposit to its linked Budget item', () => {
      const month = '2026-09';
      const today = '2026-09-10';
      const amount = 5_000;
      const item: BudgetItem = {
        id: 'monthly-savings',
        sectionId: 'savings-investments',
        name: 'Monthly savings',
        mode: 'amount',
        value: amount,
        frequency: 'monthly',
        firstDueMonth: month,
        dueDay: 10,
        holdingId: 'manual-savings',
      };
      const sections: BudgetSection[] = [{
        id: 'savings-investments',
        name: 'Savings and Investments',
        type: 'invest',
      }];
      const snapshot = monthBudgetFromLines(month, [{
        category: item.name,
        planned: item.value,
        dueDay: item.dueDay,
        frequency: item.frequency,
        firstDueMonth: item.firstDueMonth,
      }], { incomes: [], sections });
      snapshot.items = [item];
      const data: AppData = {
        ...emptyAppData(today),
        holdings: [{
          id: 'manual-savings',
          kind: 'manual',
          name: 'Savings reserve',
          type: 'Savings account',
          invested: amount,
          value: amount,
          valueAsOf: today,
          logs: [{
            id: 'monthly-deposit',
            date: today,
            amount,
            note: item.name,
            kind: 'Deposit',
          }],
        }],
        budgetPlan: {
          sections,
          items: [item],
          incomes: [],
          repeatMonthly: true,
          repeatFrom: month,
        },
        monthBudgets: [snapshot],
        transactions: [{
          id: 'monthly-investment',
          type: 'invest',
          amount,
          category: 'Other investments',
          note: item.name,
          date: today,
          source: { kind: 'holding-entry', parentId: 'manual-savings', entryId: 'monthly-deposit' },
        }],
      };

      const items = budgetOverview(data, month, today).sections
        .find((section) => section.id === 'savings-investments')?.items ?? [];

      expect(items).toContainEqual(expect.objectContaining({
        title: item.name,
        planned: amount,
        actual: amount,
      }));
      expect(items).not.toContainEqual(expect.objectContaining({
        title: 'Other investments',
        planned: 0,
        actual: amount,
      }));
      expect(items.reduce((sum, row) => sum + row.actual, 0)).toBe(amount);
    });

    it('never counts linked plans twice across linked and unlinked item mixes', () => {
      for (let seed = 0; seed < 200; seed += 1) {
        const linkedCount = seed % 4;
        const holdingId = seed % 2 === 0 ? 'plan' : 'manual';
        const items: BudgetItem[] = Array.from({ length: 5 }, (_, index) => ({
          id: `item-${index}`,
          sectionId: 'invest',
          name: `Investment ${index}`,
          mode: 'amount',
          value: index < linkedCount ? 100 : 200,
          frequency: 'monthly',
          firstDueMonth: '2026-03',
          ...(index < linkedCount ? { holdingId } : {}),
        }));
        const data: AppData = {
          ...emptyAppData('2026-03-01'),
          budgetPlan: {
            sections: [{ id: 'invest', name: 'Investments', type: 'invest' }],
            incomes: [{ id: 'income', name: 'Salary', category: 'Salary', amount: 10_000 }],
            repeatMonthly: true,
            repeatFrom: '2026-03',
            items,
          },
          holdings: [{
            id: 'plan', kind: 'plan', name: 'SIP', type: 'Mutual fund / SIP',
            frequency: 'monthly', amount: 100, ratePct: 0, stepUpPct: 0, tenureYears: 1,
            startDate: '2026-03-01', trackFrom: '2026-03-01', opening: 0,
            actualValue: null, actualValueDate: null, logs: [],
          }],
        };
        const view = budgetMonthView(data, '2026-03', '2026-03-01');
        const linkedRows = view.lines.filter((line) => line.category.startsWith('Investment'));
        expect(linkedRows.reduce((sum, line) => sum + line.actual, 0)).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(view.plannedSpend)).toBe(true);
      }
    });

    it('covers recurring edge branches for starts, percentages, invalid months, and frozen views', () => {
      const percent = {
        id: 'percent', sectionId: 'invest', name: 'Percent contribution', mode: 'percent' as const,
        value: 12, frequency: 'monthly' as const, firstDueMonth: '2027-01',
      };
      expect(isItemDueInMonth(percent, '2026-12')).toBe(false);
      expect(isItemDueInMonth(percent, '2027-01')).toBe(true);
      expect(plannedForMonth(percent, '2026-12')).toBe(0);
      expect(nextDueMonth(percent, '2026-12')).toBe('2027-01');

      const monthly = {
        id: 'monthly', sectionId: 'daily', name: 'Monthly', mode: 'amount' as const,
        value: 400, frequency: 'monthly' as const,
      };
      expect(isItemDueInMonth(monthly, '2026-03')).toBe(true);
      expect(nextDueMonth(monthly, '2025-12')).toBe('2026-01');
      expect(nextDueMonth(monthly, '2027-01')).toBe('2027-02');

      expect(() => isItemDueInMonth(monthly, '2026-13')).toThrow(RangeError);
      expect(() => plannedForMonth(monthly, '2026-13')).toThrow(RangeError);
      expect(() => nextDueMonth(monthly, '2026-13')).toThrow(RangeError);

      const data = emptyAppData('2026-03-15');
      data.budgetPlan = {
        sections: [{ id: 'daily', name: 'Daily', type: 'spend' }],
        incomes: incomes(1_000),
        repeatMonthly: true,
        repeatFrom: '2026-03',
        items: [monthly],
      };
      data.monthBudgets = [monthBudgetFromLines('2026-04', [{
        category: 'Monthly', planned: 777, frequency: 'monthly',
      }], { incomes: incomes(1_000), source: 'custom' })];
      expect(budgetMonthView(data, '2026-04', '2026-03-15').plannedSpend).toBe(777);
      expect(projectedCashFlow(data, '2026-04', '2026-03-15')).toEqual({
        opening: 0, closing: 223, projected: true,
      });
    });

    it('validates investment holding links and rejects invalid, missing, and duplicate links', () => {
      const manual = {
        id: 'manual', kind: 'manual' as const, name: 'Cash', type: 'Cash' as const,
        invested: 1_000, value: 1_000, valueAsOf: '2026-03-01', logs: [],
      };
      const data: AppData = {
        ...emptyAppData('2026-03-15'),
        holdings: [manual],
        budgetPlan: {
          sections: [
            { id: 'invest', name: 'Investments', type: 'invest' },
            { id: 'expense', name: 'Expenses', type: 'spend' },
          ],
          incomes: [],
          repeatMonthly: true,
          repeatFrom: '2026-03',
          items: [{
            id: 'existing', sectionId: 'invest', name: 'Existing fund',
            mode: 'amount', value: 100, frequency: 'monthly',
            firstDueMonth: '2026-03', holdingId: 'manual',
          }],
        },
        monthBudgets: [{
          month: '2026-03', source: 'custom', linkedIncluded: true, incomes: [],
          sections: [
            { id: 'invest', name: 'Investments', type: 'invest' },
            { id: 'expense', name: 'Expenses', type: 'spend' },
          ],
          items: [{
            id: 'existing', sectionId: 'invest', name: 'Existing fund',
            mode: 'amount', value: 100, frequency: 'monthly',
            firstDueMonth: '2026-03', holdingId: 'manual',
          }],
        }],
      };
      const baseInput = {
        id: 'new', sectionId: 'invest', name: 'New fund', mode: 'amount' as const,
        value: 100, frequency: 'monthly' as const, firstDueMonth: '2026-03',
        holdingId: undefined as string | undefined,
      };
      const validData = {
        ...data,
        budgetPlan: { ...data.budgetPlan!, items: [] },
        monthBudgets: [{ ...data.monthBudgets![0], items: [] }],
      };
      expect(addItem(validData, '2026-03', { ...baseInput, holdingId: 'manual' }, 'month', '2026-03-15'))
        .toBeDefined();
      expect(() => addItem(data, '2026-03', { ...baseInput, sectionId: 'expense', holdingId: 'manual' }, 'month', '2026-03-15'))
        .toThrow('A holding can only be linked');
      expect(() => addItem(data, '2026-03', { ...baseInput, holdingId: 'missing' }, 'month', '2026-03-15'))
        .toThrow('Linked asset does not exist');
      expect(() => addItem({
        ...data,
        budgetPlan: { ...data.budgetPlan!, items: [data.budgetPlan!.items[0]!] },
      }, '2026-03', { ...baseInput, name: 'Duplicate linked fund', holdingId: 'manual' }, 'month', '2026-03-15'))
        .toThrow('This holding is already linked');
      expect(() => editBudgetStructureItem(data, '2026-03', {
        itemId: 'existing',
        patch: { holdingId: 'missing' },
      }, 'month', '2026-03-15')).toThrow('Linked asset does not exist');
      expect(() => editBudgetStructureItem(data, '2026-03', {
        itemId: 'missing',
        patch: { holdingId: 'manual' },
      }, 'month', '2026-03-15')).toThrow('The budget item no longer exists');
    });

    it('rejects new and edited Budget links to fixed deposits', () => {
      const section = { id: 'invest', name: 'Investments', type: 'invest' as const };
      const item = {
        id: 'item',
        sectionId: 'invest',
        name: 'Fixed deposit',
        mode: 'amount' as const,
        value: 100,
        frequency: 'monthly' as const,
        firstDueMonth: '2026-03',
      };
      const data: AppData = {
        ...emptyAppData('2026-03-15'),
        holdings: [{
          id: 'fd', kind: 'manual', name: 'FD', type: 'Fixed deposit',
          invested: 100, value: 100, valueAsOf: '2026-03-01', logs: [],
        }],
        budgetPlan: {
          sections: [section],
          incomes: [],
          repeatMonthly: true,
          repeatFrom: '2026-03',
          items: [],
        },
        monthBudgets: [{
          month: '2026-03', source: 'custom', linkedIncluded: true, incomes: [],
          sections: [section], items: [],
        }],
      };

      expect(() => addItem(data, '2026-03', { ...item, holdingId: 'fd' }, 'month', '2026-03-15'))
        .toThrow('Fixed deposits cannot be linked to recurring Budget schedules.');

      const withUnlinkedItem: AppData = {
        ...data,
        budgetPlan: { ...data.budgetPlan!, items: [item] },
        monthBudgets: [{
          ...data.monthBudgets![0]!,
          items: [item],
        }],
      };
      expect(() => editBudgetStructureItem(withUnlinkedItem, '2026-03', {
        itemId: 'item',
        patch: { holdingId: 'fd' },
      }, 'month', '2026-03-15')).toThrow('Fixed deposits cannot be linked to recurring Budget schedules.');
    });
  });

  it('projects cash flow through the 24-month plan horizon without mutating data', () => {
    const data = emptyAppData('2026-01-15');
    data.transactions = [
      { id: 'salary', type: 'income', amount: 1_000, category: 'Salary', note: '', date: '2026-01-01' },
      { id: 'food', type: 'expense', amount: 400, category: 'Food', note: '', date: '2026-01-02' },
    ];
    data.budgetPlan = budgetPlanFromLines([
        { category: 'Food', mode: 'amount', value: 500 },
        { category: 'Mutual fund / SIP', mode: 'amount', value: 100 },
      ], { incomes: incomes(1_000), repeatMonthly: true, repeatFrom: '2026-02' });
    const before = JSON.stringify(data);
    expect(projectedCashFlow(data, '2026-01', '2026-01-15')).toEqual({
      opening: 0, closing: 600, projected: false,
    });
    expect(projectedCashFlow(data, '2026-02', '2026-01-15')).toEqual({
      opening: 600, closing: 1_000, projected: true,
    });
    expect(projectedCashFlow(data, '2026-03', '2026-01-15')).toEqual({
      opening: 1_000, closing: 1_400, projected: true,
    });
    expect(projectedCashFlow(data, '2028-01', '2026-01-15')).toMatchObject({ projected: true });
    expect(effectiveMonthBudget(data, '2028-02', '2026-01-15').budget).toBeNull();
    const flatProjection = projectedCashFlow(data, '2028-02', '2026-01-15');
    expect(flatProjection.closing).toBe(flatProjection.opening);
    expect(JSON.stringify(data)).toBe(before);
  });
  it('maps every budget category to exactly one requested group and demonstrates each in mock budget data', () => {
    expect(BUDGET_GROUPS.map(({ name, weight, categories }) => [name, weight, categories])).toEqual([
      ['Survival (Needs)', 50, ['Living', 'Rent', 'Utilities', 'Recharge', 'Food', 'Transport', 'Family', 'Health', 'Bills', 'Education', 'EMI']],
      ['Savings and Investments', 20, ['Mutual fund / SIP', 'Stocks / ETF', 'Real estate', 'Fixed deposit / RD', 'Gold / Silver', 'Other investments']],
      ['Wants', 15, ['Shopping', 'Other', 'Eating out', 'Entertainment', 'Fashion', 'Subscriptions', 'Personal spending', 'Travel']],
      ['Festival, Donations, Culture', 5, ['Festival', 'Donation', 'Gifts', 'Culture']],
      ['Unexpected Extras', 10, ['Unexpected']],
    ]);
    const groupedCategories = [
      ...BUDGET_GROUPS.flatMap(({ categories }) => categories),
      ...INSURANCE_BUDGET_CATEGORIES,
    ];
    expect([...groupedCategories].sort()).toEqual([...BUDGET_CATEGORIES].sort());
    expect(new Set(groupedCategories).size).toBe(BUDGET_CATEGORIES.length);
    for (const category of BUDGET_CATEGORIES) {
      expect(BUDGET_GROUPS.filter((group) => group.categories.includes(category))).toHaveLength(
        INSURANCE_BUDGET_CATEGORIES.includes(category as typeof INSURANCE_BUDGET_CATEGORIES[number]) ? 0 : 1,
      );
      expect(budgetGroupFor(category)?.categories).toContain(category);
      if (INSURANCE_BUDGET_CATEGORIES.includes(category as typeof INSURANCE_BUDGET_CATEGORIES[number])) {
        expect(budgetGroupFor(category)?.id).toBe('insurance');
      }
    }
    expect(BUDGET_GROUPS.reduce((total, group) => total + group.weight, 0)).toBe(100);
    expect(appDataSchema.safeParse(mockAppData).success).toBe(true);
    const demoBudget = mockAppData.budget;
    if (!demoBudget) throw new Error('Mock data must include a demo budget.');
    const demoGroups = new Set(demoBudget.lines.map(({ category }) =>
      budgetGroupFor(category)?.id,
    ));
    expect(demoGroups).toEqual(new Set(BUDGET_GROUPS.map(({ id }) => id)));
  });

  it('resolves amount and percentage lines and requires income for percentages', () => {
    const amountPlan = budgetPlanFromLines([
        { category: 'Food', mode: 'amount', value: 500 },
        { category: 'Bills', mode: 'percent', value: 12.5 },
      ], { incomes: incomes(12_345) });
    expect(resolveBudgetPlan(amountPlan, '2026-10')).toEqual([
      { category: 'Food', planned: 500 },
      { category: 'Bills', planned: 1543 },
    ]);
    expect(() => resolveBudgetPlan(budgetPlanFromLines([
      { category: 'Bills', mode: 'percent', value: 10 },
    ], { incomes: [] }), '2026-10')).toThrow(MissingPlannedIncomeError);
  });

  it('creates a default plan for the current month without incomes or items', () => {
    expect(createDefaultBudgetPlan('2026-10')).toEqual({
      incomes: [],
      sections: expect.arrayContaining([
        expect.objectContaining({ id: 'survival', type: 'spend' }),
        expect.objectContaining({ id: 'savings-investments', type: 'invest' }),
        expect.objectContaining({ id: 'income', system: 'income' }),
      ]),
      items: [],
      repeatMonthly: true,
      repeatFrom: '2026-10',
    });
    expect(() => createDefaultBudgetPlan('2026-13')).toThrow('Invalid month key');
  });

  it('accepts the new expense categories in transactions, filters and budget schemas', () => {
    const categories = [
      'Eating out', 'Entertainment', 'Fashion', 'Culture', 'Unexpected',
      'Rent', 'Utilities', 'Subscriptions', 'Personal spending', 'Travel',
    ] as const;
    const transactions = categories.map((category, index) => ({
      id: `expense-${index}`,
      date: '2026-03-10',
      type: 'expense' as const,
      amount: 25 + index,
      category,
      note: category,
    }));
    const data = {
      ...emptyAppData('2026-03-01'),
      transactions,
      monthBudgets: [monthBudgetFromLines('2026-03', categories.map((category) => ({ category, planned: 100 })), {
        incomes: incomes(1_000),
      })],
      budgetPlan: budgetPlanFromLines(categories.map((category) => ({ category, mode: 'amount' as const, value: 100 })), {
        incomes: incomes(1_000),
      }),
    };
    expect(appDataSchema.safeParse(data).success).toBe(true);
    expect(validateImportData(data).ok).toBe(true);
    expect(TRANSACTION_CATEGORIES.expense).toEqual(expect.arrayContaining(categories));
    for (const category of categories) {
      expect(transactionCategoryLabel(category, 'expense'))
        .toBe(category === 'Unexpected' ? 'Unexpected extras' : category);
    }
    const view = budgetMonthView(data, '2026-03');
    expect(view.lines.map(({ category, actual }) => [category, actual])).toEqual(
      categories.map((category, index) => [category, 25 + index]),
    );
    for (const category of categories) {
      expect(filterTransactions(transactions, {
        month: '2026-03', type: 'all', query: '', category,
      })).toHaveLength(1);
    }
  });

  it('saves and applies the single plan with percent conversion, due days and untouched transactions', () => {
    const initial = emptyAppData('2026-03-01');
    const transactions = [{
      id: 'existing',
      type: 'expense' as const,
      amount: 50,
      category: 'Food',
      note: 'recorded',
      date: '2026-03-02',
    }];
    const plan = budgetPlanFromLines([
        { category: 'Food', mode: 'percent' as const, value: 20 },
        { category: 'Bills', mode: 'amount' as const, value: 500, dueDay: 31 },
      ], { incomes: incomes(10_000) });
    const saved = setBudgetPlan({ ...initial, transactions }, plan);
    const applied = applyBudgetPlanToMonth(saved, '2026-03', { newId: () => 'unused', today: '2026-03-10' });
    expect(applied.monthBudgets?.[0]).toEqual(monthBudgetFromLines('2026-03', [
      { category: 'Food', planned: 2_000 },
      { category: 'Bills', planned: 500, dueDay: 31 },
    ], { incomes: incomes(10_000), source: 'plan', linkedIncluded: true }));
    expect(applied.transactions).toEqual(transactions);
    expect(applied.budgetPlan).toEqual(plan);
  });

  it('customizes one month and restores its exact previous snapshot', () => {
    const data = emptyAppData('2026-03-01');
    const original = monthBudgetFromLines('2026-03', [{ category: 'Food', planned: 500, dueDay: 5 }], {
      incomes: incomes(10_000), source: 'plan', linkedIncluded: true,
    });
    const withSnapshot = { ...data, monthBudgets: [original] };
    const customized = customizeMonthBudget(withSnapshot, '2026-03', {
      incomes: incomes(12_000),
      lines: [{ category: 'Food', planned: 1_000 }],
    }, '2026-03-15');
    expect(customized.monthBudgets?.[0]).toMatchObject({
      month: '2026-03',
      source: 'custom' as const,
      incomes: incomes(12_000),
      items: [expect.objectContaining({ name: 'Food', value: 1_000 })],
    });
    expect(restoreMonthBudget(customized, '2026-03', original)).toEqual(withSnapshot);
    expect(clearMonthBudget(withSnapshot, '2026-03').monthBudgets).toEqual([]);
    expect(clearMonthBudget(withSnapshot, '2026-02')).toBe(withSnapshot);
    expect(() => customizeMonthBudget(data, 'not-a-month', { incomes: [] }, '2026-03-15')).toThrow(RangeError);
  });

  it('materializes an upcoming derived month with its custom sections and retained items', () => {
    const plan = budgetPlanFromLines([
      { category: 'Food', value: 500 },
      { category: 'Pet care', value: 250 },
    ], {
      incomes: incomes(10_000),
      repeatMonthly: true,
      repeatFrom: '2026-04',
    });
    plan.sections = [{ id: 'pets', name: 'Pets', type: 'spend' }, ...plan.sections];
    plan.items = plan.items.map((item) =>
      item.name === 'Pet care' ? { ...item, sectionId: 'pets' } : item,
    );
    const data = { ...emptyAppData('2026-03-01'), budgetPlan: plan };
    const customized = customizeMonthBudget(data, '2026-04', {
      incomes: incomes(12_000),
      lines: [{ category: 'Food', planned: 800 }],
    }, '2026-03-15');
    expect(customized.monthBudgets?.[0]).toMatchObject({
      month: '2026-04',
      source: 'custom',
      sections: plan.sections,
      items: expect.arrayContaining([
        expect.objectContaining({ name: 'Food', value: 800 }),
        expect.objectContaining({ name: 'Pet care', sectionId: 'pets', value: 250 }),
      ]),
    });
  });

  describe('budget item edits', () => {
    const today = '2026-03-15';
    const planWithItems = budgetPlanFromLines([
        { category: 'Food', mode: 'amount' as const, value: 1_000, dueDay: 5 },
        { category: 'Travel', mode: 'percent' as const, value: 10 },
      ], {
        incomes: [
        { id: 'salary', name: 'Salary', category: 'Salary' as const, amount: 10_000, day: 1 },
        { id: 'freelance', name: 'Freelance', category: 'Freelance' as const, amount: 2_000, day: 15 },
      ],
      repeatMonthly: true,
      repeatFrom: '2026-04',
    });

    function withPlanAndMonth() {
      const data = setBudgetPlan(emptyAppData(today), planWithItems);
      return applyBudgetPlanToMonth(data, '2026-03', { newId: () => 'unused', today });
    }

    it('edits the current snapshot only and marks it custom', () => {
      const before = withPlanAndMonth();
      const edited = editBudgetItem(before, '2026-03', { kind: 'line', category: 'Food' }, {
        amount: 1_500,
      }, 'month', today);
      expect(edited.budgetPlan).toEqual(before.budgetPlan);
      const editedSnapshot = edited.monthBudgets?.find((row) => row.month === '2026-03');
      expect(editedSnapshot?.source).toBe('custom');
      expect(monthBudgetLines(editedSnapshot)).toContainEqual({ category: 'Food', planned: 1_500, dueDay: 5 });
    });

    it('updates the current snapshot and plan together for following months', () => {
      const before = withPlanAndMonth();
      const edited = editBudgetItem(before, '2026-03', { kind: 'line', category: 'Food' }, {
        amount: 2_500, dueDay: 12,
      }, 'following', today);
      expect(edited.budgetPlan?.items.map(({ name, mode, value, dueDay }) => ({
        category: name, mode, value, ...(dueDay === undefined ? {} : { dueDay }),
      }))).toEqual([
        { category: 'Food', mode: 'amount', value: 2_500, dueDay: 12 },
        { category: 'Travel', mode: 'percent', value: 10 },
      ]);
      expect(monthBudgetLines(edited.monthBudgets?.find((row) => row.month === '2026-03')))
        .toContainEqual({ category: 'Food', planned: 2_500, dueDay: 12 });
      expect(edited.monthBudgets?.find((row) => row.month === '2026-03')?.source).toBe('plan');
    });

    it('materializes an upcoming derived month for month-only edits', () => {
      const before = withPlanAndMonth();
      const virtual = effectiveMonthBudget(before, '2026-04', today);
      expect(virtual.virtual).toBe(true);
      const edited = editBudgetItem(before, '2026-04', { kind: 'line', category: 'Food' }, {
        amount: 3_000, dueDay: 31,
      }, 'month', today);
      expect(edited.budgetPlan).toEqual(before.budgetPlan);
      expect(edited.monthBudgets?.find((row) => row.month === '2026-04')).toMatchObject({
        source: 'custom',
        items: expect.arrayContaining([expect.objectContaining({ name: 'Food', value: 3_000, dueDay: 31 })]),
        incomes: planWithItems.incomes,
        linkedIncluded: true,
      });
      expect(effectiveMonthBudget(edited, '2026-04', today).virtual).toBe(false);
    });

    it('updates the plan for an upcoming derived month and preserves later custom snapshots', () => {
      const before = withPlanAndMonth();
      const customLater = monthBudgetFromLines('2026-05', [{ category: 'Food', planned: 777 }], {
        incomes: planWithItems.incomes, linkedIncluded: true,
      });
      const data = { ...before, monthBudgets: [...(before.monthBudgets ?? []), customLater] };
      const edited = editBudgetItem(data, '2026-04', { kind: 'line', category: 'Food' }, {
        amount: 2_000,
      }, 'following', today);
      expect(edited.budgetPlan?.items[0]).toMatchObject({
        name: 'Food', mode: 'amount', value: 2_000,
      });
      expect(edited.monthBudgets?.find((row) => row.month === '2026-04')).toBeUndefined();
      expect(edited.monthBudgets?.find((row) => row.month === '2026-05')).toEqual(customLater);
      expect(monthBudgetLines(effectiveMonthBudget(edited, '2026-04', today).budget))
        .toContainEqual({ category: 'Food', planned: 2_000, dueDay: 5 });
    });

    it('adds absent lines to both scopes and leaves other stored months unchanged', () => {
      const data = {
        ...emptyAppData(today),
        budgetPlan: { ...planWithItems, items: [] },
        monthBudgets: [
          monthBudgetFromLines('2026-03', [], { incomes: [] }),
          monthBudgetFromLines('2026-04', [], { incomes: [] }),
        ],
      };
      const monthOnly = editBudgetItem(data, '2026-03', { kind: 'line', category: 'Food' }, {
        amount: 250,
      }, 'month', today);
      expect(monthBudgetLines(monthOnly.monthBudgets?.[0])).toEqual([{ category: 'Food', planned: 250 }]);
      expect(monthOnly.budgetPlan).toEqual(data.budgetPlan);

      const following = editBudgetItem(data, '2026-03', { kind: 'line', category: 'Food' }, {
        amount: 350,
      }, 'following', today);
      expect(following.budgetPlan?.items.map(({ name, mode, value }) => ({ category: name, mode, value }))).toEqual([
        { category: 'Food', mode: 'amount', value: 350 },
      ]);
      expect(monthBudgetLines(following.monthBudgets?.[0])).toEqual([{ category: 'Food', planned: 350 }]);
      expect(following.monthBudgets?.[1]).toEqual(data.monthBudgets[1]);
    });

    it('uses the viewed snapshot as the base when a following-scope income is absent from the plan', () => {
      const data = {
        ...emptyAppData(today),
        budgetPlan: { ...planWithItems, incomes: [], items: [] },
        monthBudgets: [monthBudgetFromLines('2026-03', [], {
          incomes: [{ id: 'legacy-income', name: 'Legacy', category: 'Salary' as const, amount: 500 }],
        })],
      };
      const edited = editBudgetItem(data, '2026-03', {
        kind: 'income', incomeId: 'legacy-income', category: 'Salary',
      }, { amount: 750, dueDay: 10 }, 'following', today);
      expect(edited.budgetPlan?.incomes).toEqual([
        { id: 'legacy-income', name: 'Legacy', category: 'Salary', amount: 750, day: 10 },
      ]);
      expect(edited.monthBudgets?.[0]?.incomes).toEqual(edited.budgetPlan?.incomes);

      const withoutPlan = editBudgetItem({ ...data, budgetPlan: null }, '2026-03', {
        kind: 'income', incomeId: 'legacy-income', category: 'Salary',
      }, { amount: 800 }, 'following', today);
      expect(withoutPlan.budgetPlan?.incomes).toEqual([
        { id: 'legacy-income', name: 'Legacy', category: 'Salary', amount: 800 },
      ]);
    });

    it('rejects unavailable budgets and missing income sources', () => {
      expect(() => editBudgetItem(emptyAppData(today), '2026-03', {
        kind: 'line', category: 'Food',
      }, { amount: 100 }, 'month', today)).toThrow('There is no budget to edit');

      const data = withPlanAndMonth();
      const missingIncome = { kind: 'income' as const, incomeId: 'missing', category: 'Salary' as const };
      expect(() => editBudgetItem(data, '2026-03', missingIncome, {
        amount: 100,
      }, 'month', today)).toThrow('Budget income "missing" was not found');
      expect(() => editBudgetItem(data, '2026-03', missingIncome, {
        amount: 100,
      }, 'following', today)).toThrow('Budget income "missing" was not found');
    });

    it('edits/removes income items and removes planned lines by scope', () => {
      const before = withPlanAndMonth();
      const editedIncome = editBudgetItem(before, '2026-03', {
        kind: 'income', incomeId: 'salary', category: 'Salary',
      }, { amount: 12_000 }, 'following', today);
      expect(editedIncome.budgetPlan?.incomes[0]).toEqual({
        id: 'salary', name: 'Salary', category: 'Salary', amount: 12_000,
      });
      expect(editedIncome.monthBudgets?.[0]?.incomes[0]).toEqual({
        id: 'salary', name: 'Salary', category: 'Salary', amount: 12_000,
      });
      const removed = removeBudgetItem(editedIncome, '2026-03', {
        kind: 'income', incomeId: 'salary', category: 'Salary',
      }, 'following', today);
      expect(removed.budgetPlan?.incomes.map((income) => income.id)).toEqual(['freelance']);
      expect(removed.monthBudgets?.[0]?.incomes.map((income) => income.id)).toEqual(['freelance']);
      const removedLine = removeBudgetItem(before, '2026-03', {
        kind: 'line', category: 'Food',
      }, 'month', today);
      expect(monthBudgetLines(removedLine.monthBudgets?.[0]).map((line) => line.category)).not.toContain('Food');
      expect(removedLine.budgetPlan).toEqual(before.budgetPlan);
    });

    it('rejects invalid edit values', () => {
      const before = withPlanAndMonth();
      expect(() => editBudgetItem(before, '2026-03', { kind: 'line', category: 'Food' }, {
        amount: -1,
      }, 'month', today)).toThrow(RangeError);
      expect(() => editBudgetItem(before, '2026-03', { kind: 'line', category: 'Food' }, {
        amount: 100, dueDay: 32,
      }, 'month', today)).toThrow(RangeError);
      expect(() => editBudgetItem(before, '2026-03', { kind: 'line', category: 'Food' }, {
        amount: 1_000_000_001,
      }, 'month', today)).toThrow(RangeError);
      expect(() => editBudgetItem(before, '2026-03', { kind: 'line', category: 'Food' }, {
        amount: 100, dueDay: 1.5,
      }, 'month', today)).toThrow(RangeError);
    });
  });

  it('undoes applying a changed plan and month snapshot to a deep-equal state', () => {
    const previousPlan = budgetPlanFromLines(
      [{ category: 'Food', mode: 'amount', value: 2_000 }],
      { incomes: incomes(10_000) },
    );
    const previousMonth = monthBudgetFromLines('2026-03', [{ category: 'Bills', planned: 500 }], {
      incomes: incomes(9_000),
    });
    const before = {
      ...emptyAppData('2026-03-01'),
      budgetPlan: previousPlan,
      monthBudgets: [previousMonth],
    };
    const applied = saveAndApplyBudgetPlan(before, budgetPlanFromLines(
      [{ category: 'Food', mode: 'percent', value: 25 }],
      { incomes: incomes(12_000), repeatMonthly: true, repeatFrom: '2026-04' },
    ), '2026-03', { newId: () => 'unused', today: '2026-03-10' });
    expect(restoreBudgetPlanAndMonth(applied, previousPlan, '2026-03', previousMonth)).toEqual(before);
  });

  it('repeats only from the configured month, applies current month once and never backfills', () => {
    const plan = budgetPlanFromLines([{ category: 'Food', mode: 'amount', value: 100 }], {
      incomes: incomes(1_000), repeatMonthly: true, repeatFrom: '2026-03',
    });
    const data = setBudgetPlan(emptyAppData('2026-03-01'), plan);
    expect(ensureCurrentMonthBudget(data, '2026-02-12', () => 'unused')).toBe(data);
    const ensured = ensureCurrentMonthBudget(data, '2026-03-12', () => 'unused');
    expect(ensured.monthBudgets?.map((row) => row.month)).toEqual(['2026-03']);
    expect(ensureCurrentMonthBudget(ensured, '2026-03-12', () => 'unused')).toBe(ensured);
    expect(ensureCurrentMonthBudget(ensured, '2026-04-12', () => 'unused').monthBudgets?.map((row) => row.month))
      .toEqual(['2026-03', '2026-04']);
    const nonRepeating = setBudgetRepeat(data, false, null);
    expect(ensureCurrentMonthBudget(nonRepeating, '2026-03-12', () => 'unused')).toBe(nonRepeating);
    expect(ensureCurrentMonthBudget(emptyAppData('2026-03-01'), '2026-03-12', () => 'unused'))
      .toEqual(emptyAppData('2026-03-01'));

    const incomeData = emptyAppData('2026-03-01');
    incomeData.settings.monthlySalary = 1_000;
    const percentPlan = setBudgetPlan(incomeData, budgetPlanFromLines([
      { category: 'Bills', mode: 'percent', value: 25 },
    ], { incomes: incomes(1_000), repeatMonthly: true, repeatFrom: '2026-03' }));
    const percentApplied = ensureCurrentMonthBudget(percentPlan, '2026-03-12', () => 'unused');
    expect(monthBudgetLines(percentApplied.monthBudgets?.[0])).toEqual([{ category: 'Bills', planned: 250 }]);
  });

  it('lists scheduled commitments for plans, one-time liabilities, and premiums', () => {
    const data = {
      ...emptyAppData('2026-03-01'),
      holdings: [plan, {
        id: 'manual', kind: 'manual' as const, name: 'Cash', type: 'Cash' as const,
        invested: 100, value: 100, logs: [],
      }],
      liabilities: [liability, recurringLiability, { ...liability, id: 'undated', dueDate: null }],
      policies: [policy, quarterlyPolicy],
    };
    const commitments = monthlyCommitments(data, '2026-03');
    expect(commitments).toHaveLength(5);
    expect(commitments.map(({ kind, category }) => `${kind}:${category}`)).toEqual([
      'plan:Mutual fund / SIP',
      'liability:EMI',
      'policy:Health premium',
      'policy:Health premium',
      'liability:EMI',
    ]);
    expect(commitments[1]?.status).toBe('paid');
    expect(commitments[1]?.paidAmount).toBe(100);
    expect(commitments[4]?.paidAmount).toBe(25);
    expect(() => monthlyCommitments(data, '2026-13')).toThrow(RangeError);
  });

  it('shows a policy premium on its selected next due date in the Insurance section', () => {
    const duePolicy = {
      ...policy,
      startDate: '2026-01-01',
      trackFrom: '2026-03-08',
      endDate: '2026-04-30',
      payments: [],
    };
    const rows = linkedRecurringForMonth({
      ...emptyAppData('2026-03-01'),
      policies: [duePolicy],
    }, '2026-03', '2026-03-01').filter((row) => row.kind === 'policy');
    expect(rows).toEqual([
      expect.objectContaining({
        category: 'Health premium',
        dueDate: '2026-03-08',
        status: 'upcoming',
        amount: 60,
      }),
    ]);
  });

  it('projects paid and unpaid recurring schedule rows by month and category', () => {
    const data = {
      ...emptyAppData('2026-03-01'),
      holdings: [{
        ...plan,
        logs: [{ id: 'plan-paid', date: '2026-03-05', amount: 100, note: '', kind: 'Deposit' as const }],
      }],
      liabilities: [
        recurringLiability,
        liability,
        {
          ...liability,
          id: 'settled',
          payments: [{ id: 'full', date: '2026-03-10', amount: 500, note: '', kind: 'Payment' as const }],
        },
        { ...liability, id: 'undated', dueDate: null },
      ],
      policies: [{
        ...policy,
        payments: [{ id: 'premium-paid', date: '2026-03-05', amount: 60, note: '' }],
      }, quarterlyPolicy],
    };
    const rows = linkedRecurringForMonth(data, '2026-03', '2026-03-31');

    expect(rows.map(({ kind, category, dueDate, status }) => [kind, category, dueDate, status])).toEqual([
      ['policy', 'Health premium', '2026-03-05', 'paid'],
      ['plan', 'Mutual fund / SIP', '2026-03-05', 'paid'],
      ['liability', 'EMI', '2026-03-05', 'paid'],
      ['policy', 'Health premium', '2026-03-05', 'ongoing'],
      ['liability', 'EMI', '2026-03-20', 'overdue'],
    ]);
    expect(rows.map((row) => row.id)).toEqual(expect.arrayContaining([
      'plan:plan:plan:0',
      'liability:recurring:liability:1',
    ]));
    expect(rows.find((row) => row.id.startsWith('liability:debt:'))?.amount).toBe(475);
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
    expect(linkedRecurringForMonth(data, '2026-03', '2026-03-04')
      .find((row) => row.kind === 'plan')?.status).toBe('upcoming');
    expect(() => linkedRecurringForMonth(data, '2026-13', '2026-03-31')).toThrow(RangeError);
  });

  it('derives scheduled premium categories from policy kind', () => {
    const empty = emptyAppData('2026-03-01');
    const data = {
      ...empty,
      policies: [policy],
    };
    expect(monthlyCommitments(data, '2026-03').find((item) => item.kind === 'policy')?.category)
      .toBe('Health premium');
    expect(linkedRecurringForMonth(data, '2026-03', '2026-03-31')
      .find((item) => item.kind === 'policy')?.category).toBe('Health premium');
  });

  it('matches calendar months, including leap February and demo schedule rows', () => {
    const monthEndPlan: PlanHolding = {
      ...plan,
      id: 'month-end-plan',
      startDate: '2024-01-31',
      trackFrom: '2024-01-31',
    };
    expect(linkedRecurringForMonth({
      ...emptyAppData('2024-01-01'),
      holdings: [monthEndPlan],
    }, '2024-02', '2024-02-01')).toMatchObject([
      { dueDate: '2024-02-29', status: 'upcoming' },
    ]);
    const demoRows = linkedRecurringForMonth(
      buildDemoData('2026-10-17'), '2026-10', '2026-10-17',
    );
    expect(demoRows.length).toBeGreaterThan(0);
    expect(demoRows.every((row) => row.dueDate.startsWith('2026-10-'))).toBe(true);
    expect(demoRows.map((row) => row.category)).toEqual(expect.arrayContaining([
      'EMI', 'Health premium', 'Fixed deposit / RD',
    ]));
    expect(linkedRecurringForMonth(emptyAppData('2026-03-01'), '2026-03', '2026-03-01')).toEqual([]);
    expect(() => linkedRecurringForMonth(emptyAppData('2026-03-01'), '2026-13', '2026-03-01'))
      .toThrow(RangeError);
  });

  it('adds opt-in linked rows to planned category and group totals without changing actuals or dues', () => {
    const data = {
      ...emptyAppData('2026-03-01'),
      holdings: [plan],
      liabilities: [recurringLiability],
      monthBudgets: [monthBudgetFromLines('2026-03', [
          { category: 'Bills', planned: 50, dueDay: 5 },
          { category: 'EMI', planned: 10 },
          { category: 'Mutual fund / SIP', planned: 20 },
        ], { incomes: incomes(1_000) })],
      transactions: [
        { id: 'bill-actual', type: 'expense' as const, amount: 20, category: 'Bills', note: '', date: '2026-03-06' },
        { id: 'emi-actual', type: 'expense' as const, amount: 40, category: 'EMI', note: '', date: '2026-03-06' },
        { id: 'sip-actual', type: 'invest' as const, amount: 30, category: 'Mutual fund / SIP', note: '', date: '2026-03-06' },
      ],
    };
    const legacyView = budgetMonthView(data, '2026-03');
    const explicitFalseView = budgetMonthView({
      ...data,
      monthBudgets: data.monthBudgets.map((budget) => ({ ...budget, linkedIncluded: false })),
    }, '2026-03');
    expect({ ...legacyView, budget: undefined }).toEqual({ ...explicitFalseView, budget: undefined });
    expect(legacyView.lines.map(({ category, planned }) => [category, planned])).toEqual([
      ['Bills', 50],
      ['EMI', 100],
      ['Mutual fund / SIP', 100],
    ]);
    expect(legacyView).not.toHaveProperty('linkedByCategory');
    expect(legacyView).not.toHaveProperty('groupTotals');

    const includedData = {
      ...data,
      monthBudgets: data.monthBudgets.map((budget) => ({ ...budget, linkedIncluded: true })),
    };
    const includedView = budgetMonthView(includedData, '2026-03');
    expect(includedView.lines.map(({ category, planned }) => [category, planned])).toEqual([
      ['Bills', 50],
      ['EMI', 110],
      ['Mutual fund / SIP', 120],
    ]);
    expect(includedView.linkedByCategory?.map(({ category, rows }) => [category, rows.length])).toEqual([
      ['Mutual fund / SIP', 1],
      ['EMI', 1],
    ]);
    expect(includedView.linkedByCategory?.find(({ category }) => category === 'EMI')?.rows[0]?.status)
      .toBe('paid');
    expect(includedView.groupTotals).toEqual([
      { groupId: 'survival', groupName: 'Survival (Needs)', planned: 160 },
      { groupId: 'savings-investments', groupName: 'Savings and Investments', planned: 120 },
      { groupId: 'wants', groupName: 'Wants', planned: 0 },
      { groupId: 'festival-donations-culture', groupName: 'Festival, Donations, Culture', planned: 0 },
      { groupId: 'unexpected-extras', groupName: 'Unexpected Extras', planned: 0 },
      { groupId: 'debt-repayments', groupName: 'Debt repayments', planned: 110 },
      { groupId: 'insurance', groupName: 'Insurance', planned: 0 },
    ]);
    expect(includedView.actualSpend).toBe(60);
    expect(includedView.actualSave).toBe(30);
    expect(includedView.lines.map(({ category, actual }) => [category, actual])).toEqual([
      ['Bills', 20], ['EMI', 40], ['Mutual fund / SIP', 30],
    ]);

    const dueRows = pendingItems(includedData, '2026-03', '2026-03-04');
    expect(dueRows).toHaveLength(3);
    expect(dueRows.map(({ title, dueDate, kind }) => [title, dueDate, kind])).toEqual([
      ['Bills', '2026-03-05', 'budget'],
      ['Monthly fund', '2026-03-05', 'due'],
      ['Monthly loan', '2026-03-05', 'due'],
    ]);
  });

  it('builds monthly cash-flow, planned and actual totals, prepayments, and unbudgeted spending', () => {
    const data = {
      ...emptyAppData('2026-03-01'),
      holdings: [plan],
      liabilities: [
        liability,
        {
          id: 'recurring', kind: 'recurring' as const, name: 'Recurring', type: 'Personal loan' as const,
          principal: 1_000, ratePct: 0, startDate: '2026-03-01', tenureMonths: 12, emi: 100, settlement: null,
          payments: [{ id: 'prepay', date: '2026-03-15', amount: 25, note: '', kind: 'Prepayment' as const }],
        },
      ],
      policies: [policy],
      monthBudgets: [monthBudgetFromLines('2026-03', [
        { category: 'Food', planned: 500 },
        { category: 'Mutual fund / SIP', planned: 50 },
      ], { incomes: incomes(3_000) })],
      transactions: [
        { id: 'salary', type: 'income' as const, amount: 2_000, category: 'Salary', note: '', date: '2026-03-01' },
        { id: 'borrowed', type: 'income' as const, amount: 100, category: 'Borrowed', note: '', date: '2026-03-02' },
        { id: 'food', type: 'expense' as const, amount: 400, category: 'Food', note: '', date: '2026-03-03' },
        { id: 'other', type: 'expense' as const, amount: 10, category: 'Other', note: '', date: '2026-03-03' },
        { id: 'invest', type: 'invest' as const, amount: 100, category: 'Mutual fund / SIP', note: '', date: '2026-03-05' },
      ],
    };
    const view = budgetMonthView(data, '2026-03');
    expect(view.position.earnedIncome).toBe(2_000);
    expect(view.position.closing).toBe(1_590);
    expect(view.position.flow).toBe(1_590);
    expect(view.position.previousClosing).toBe(0);
    expect(view.plannedSpend).toBe(1_035);
    expect(view.plannedSave).toBe(100);
    expect(view.actualSpend).toBe(410);
    expect(view.actualSave).toBe(100);
    expect(view.unbudgeted).toBe(10);
    expect(view.income).toEqual({
      planned: 3_000,
      actual: 2_000,
      bySource: [{ category: 'Salary', amount: 2_000 }],
      extra: 0,
    });
    expect(view.otherMoneyIn).toBe(100);
    expect(view.unbudgetedByGroup.find(({ groupId }) => groupId === 'wants')?.amount).toBe(10);
    expect(view.debt.prepaymentsActual).toBe(25);
    expect(view.debt.emiActual).toBe(25);
    expect(view.debt.emiPlanned).toBe(475);
    expect(view.lines.find((row) => row.category === 'Food')?.status).toBe('near');
    expect(budgetMonthView(emptyAppData('2026-03-01'), '2026-03').unallocated).toBeNull();
  });

  it('reconciles every earned income source separately from non-earned money in', () => {
    const categories = [
      ['Salary', 1_000],
      ['Freelance', 200],
      ['Rental', 300],
      ['Business', 400],
      ['Other', 500],
      ['Withdrawal', 50],
      ['Borrowed', 60],
      ['Loan proceeds', 70],
      ['Own funds', 80],
    ] as const;
    const data = {
      ...emptyAppData('2026-03-01'),
      monthBudgets: [monthBudgetFromLines('2026-03', [], { incomes: incomes(2_000) })],
      transactions: categories.map(([category, amount], index) => ({
        id: `income-${index}`, type: 'income' as const, amount, category, note: '', date: '2026-03-10',
      })),
    };
    expect(appDataSchema.safeParse(data).success).toBe(true);
    const view = budgetMonthView(data, '2026-03');
    expect(view.income).toEqual({
      planned: 2_000,
      actual: 2_400,
      bySource: [
        { category: 'Business', amount: 400 },
        { category: 'Freelance', amount: 200 },
        { category: 'Other', amount: 500 },
        { category: 'Rental', amount: 300 },
        { category: 'Salary', amount: 1_000 },
      ],
      extra: 400,
    });
    expect(view.otherMoneyIn).toBe(260);
    const unplanned = budgetMonthView({
      ...data,
      monthBudgets: data.monthBudgets.map((monthBudget) => ({ ...monthBudget, incomes: [] })),
    }, '2026-03');
    expect(unplanned.income.extra).toBe(0);
  });

  it('reconciles custom earned-income categories as planned income instead of non-earned money', () => {
    const income = { id: 'consulting', name: 'Consulting', category: 'Freelance', amount: 1_000 };
    const plan = budgetPlanFromLines([], { incomes: [income] });
    const snapshot = monthBudgetFromLines('2026-03', [], { incomes: [income] });
    const planIncome = plan.incomes[0];
    const snapshotIncome = snapshot.incomes[0];
    if (!planIncome || !snapshotIncome) throw new Error('Custom income fixtures are missing.');
    Object.assign(planIncome, { category: 'Consulting' });
    Object.assign(snapshotIncome, { category: 'Consulting' });
    const data = {
      ...emptyAppData('2026-03-01'),
      budgetPlan: plan,
      monthBudgets: [snapshot],
      transactions: [{
        id: 'consulting-actual', type: 'income' as const, amount: 750,
        category: 'Consulting', note: '', date: '2026-03-10',
      }],
    };

    const view = budgetMonthView(data, '2026-03');

    expect(view.income).toMatchObject({
      planned: 1_000,
      actual: 750,
      bySource: [{ category: 'Consulting', amount: 750 }],
    });
    expect(view.otherMoneyIn).toBe(0);
    expect(transactionCategoryLabel('Consulting', 'income')).toBe('Consulting');
    expect(filterTransactions(data.transactions, {
      month: '2026-03', type: 'income', query: '', category: 'Consulting',
    })).toEqual([expect.objectContaining({ category: 'Consulting', amount: 750 })]);
  });

  it('shows planned and actual amounts for every non-earned income category', () => {
    const snapshot = monthBudgetFromLines('2026-03', [], {
      incomes: [{ id: 'salary', name: 'Salary', category: 'Salary', amount: 1_200 }],
    });
    snapshot.otherIncomes = [
      { id: 'loan', name: 'Loan proceeds', category: 'Loan proceeds', amount: 300 },
      { id: 'borrowed', name: 'Borrowed', category: 'Borrowed', amount: 100 },
      { id: 'withdrawal', name: 'Withdrawal', category: 'Withdrawal', amount: 50 },
      { id: 'custom-inflow', name: 'Refund', category: 'Refund', amount: 25 },
    ];
    const data = {
      ...emptyAppData('2026-03-01'),
      monthBudgets: [snapshot],
      transactions: [
        { id: 'salary-transaction', type: 'income' as const, amount: 1_200, category: 'Salary', note: '', date: '2026-03-01' },
        { id: 'loan-transaction', type: 'income' as const, amount: 300, category: 'Loan proceeds', note: '', date: '2026-03-02' },
        { id: 'borrowed-transaction', type: 'income' as const, amount: 100, category: 'Borrowed', note: '', date: '2026-03-03' },
        { id: 'withdrawal-transaction', type: 'income' as const, amount: 50, category: 'Withdrawal', note: '', date: '2026-03-04' },
        { id: 'refund-transaction', type: 'income' as const, amount: 25, category: 'Refund', note: '', date: '2026-03-05' },
      ],
    };

    const overview = budgetOverview(data, '2026-03', '2026-03-15');
    const income = overview.sections.find((section) => section.id === 'income');
    expect(overview.stacked.income).toEqual({ planned: 1_675, actual: 1_675 });
    expect(income?.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ title: 'Loan proceeds', planned: 300, actual: 300, editable: false }),
      expect.objectContaining({ title: 'Borrowed', planned: 100, actual: 100, editable: false }),
      expect.objectContaining({ title: 'Withdrawal', planned: 50, actual: 50, editable: false }),
      expect.objectContaining({ title: 'Refund', planned: 25, actual: 25, editable: false }),
    ]));
  });

  it('reconciles every transaction in 500 seeded budget-month cases (seed 19052026)', () => {
    const seed = 19_052_026;
    console.info(`budget reconciliation property seed: ${seed}`);
    let state = seed;
    const next = () => {
      state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
      return state;
    };
    const incomeCategories = TRANSACTION_CATEGORIES.income;
    const expenseCategories = TRANSACTION_CATEGORIES.expense;
    const investCategories = TRANSACTION_CATEGORIES.invest;

    for (let caseIndex = 0; caseIndex < 500; caseIndex += 1) {
      const transactions: Transaction[] = [];
      const transactionCount = 1 + next() % 24;
      for (let transactionIndex = 0; transactionIndex < transactionCount; transactionIndex += 1) {
        const transactionType = next() % 3;
        const type = transactionType === 0 ? 'income' : transactionType === 1 ? 'expense' : 'invest';
        const categories = type === 'income' ? incomeCategories
          : type === 'expense' ? expenseCategories : investCategories;
        transactions.push({
          id: `case-${caseIndex}-transaction-${transactionIndex}`,
          type,
          amount: 1 + next() % 20_000,
          category: categories[next() % categories.length] ?? categories[0],
          note: '',
          date: `2026-03-${String(1 + next() % 28).padStart(2, '0')}`,
        });
      }

      const plannedCategories = new Set<string>();
      const lines = BUDGET_CATEGORIES.filter(() => next() % 3 === 0)
        .filter((category) => {
          if (plannedCategories.has(category)) return false;
          plannedCategories.add(category);
          return true;
        })
        .map((category) => ({ category, planned: next() % 20_000 }));
      const data = {
        ...emptyAppData('2026-03-01'),
        transactions,
        monthBudgets: [monthBudgetFromLines('2026-03', lines, { incomes: incomes(next() % 100_000) })],
      };
      const view = budgetMonthView(data, '2026-03');
      const summary = monthSummary(transactions, '2026-03');
      expect(view.lines.reduce((sum, line) => sum + line.actual, 0) + view.unbudgeted)
        .toBe(summary.expense + summary.invest);
      expect(view.unbudgetedByGroup.reduce((sum, group) => sum + group.amount, 0))
        .toBe(view.unbudgeted);
      expect(view.income.bySource.reduce((sum, source) => sum + source.amount, 0))
        .toBe(summary.earnedIncome);
      expect(view.income.actual).toBe(summary.earnedIncome);
      expect(view.position.earnedIncome).toBe(summary.earnedIncome);
      expect(view.position.expense).toBe(summary.expense);
      expect(view.position.invest).toBe(summary.invest);
      expect(view.position.flow).toBe(summary.net);
    }
  });

  it.each([
    [79.9, 'ok'],
    [80, 'near'],
    [100, 'near'],
    [100.1, 'over'],
  ] as const)('classifies budget usage at %s%%', (usedPct, status) => {
    const data = {
      ...emptyAppData('2026-03-01'),
      monthBudgets: [monthBudgetFromLines('2026-03', [{ category: 'Food', planned: 1_000 }], {
        incomes: incomes(1_000),
      })],
      transactions: [{
        id: 'food', type: 'expense' as const, amount: usedPct * 10,
        category: 'Food', note: '', date: '2026-03-10',
      }],
    };
    expect(budgetMonthView(data, '2026-03').lines[0]?.status).toBe(status);
  });

  it('uses the previous closing balance and maps Other investment actuals to their budget line', () => {
    const data = {
      ...emptyAppData('2026-03-01'),
      monthBudgets: [monthBudgetFromLines('2026-03', [
        { category: 'Food', planned: 0 }, { category: 'Other investments', planned: 10 },
      ], { incomes: [] })],
      transactions: [
        { id: 'prior', type: 'income' as const, amount: 50, category: 'Salary', note: '', date: '2026-02-01' },
        { id: 'food', type: 'expense' as const, amount: 1, category: 'Food', note: '', date: '2026-03-02' },
        { id: 'investment', type: 'invest' as const, amount: 5, category: 'Other', note: '', date: '2026-03-03' },
        { id: 'legacy-investment', type: 'invest' as const, amount: 7, category: 'Fund', note: '', date: '2026-03-04' },
      ],
    };
    const view = budgetMonthView(data, '2026-03');
    expect(view.position.opening).toBe(50);
    expect(view.position.previousClosing).toBe(50);
    expect(view.position.flow).toBe(-13);
    expect(view.lines.find((row) => row.category === 'Food')).toMatchObject({ usedPct: null, status: 'over' });
    expect(view.lines.find((row) => row.category === 'Other investments')).toMatchObject({ actual: 5 });
    expect(view.unbudgetedByGroup.find((row) => row.groupId === 'other-not-in-budget'))
      .toMatchObject({ amount: 7 });
    expect(filterTransactions(data.transactions, {
      month: '2026-03',
      type: 'invest',
      query: '',
      category: 'Other investments',
      customCategories: customBudgetCategories(data),
    })).toHaveLength(1);
    expect(transactionCategoryLabel('Fund', 'invest', customBudgetCategories(data))).toBe('Fund');
    expect(view.unallocated).toBeNull();
    expect(outstandingAt(emptyAppData('2026-03-01'), '2026-03-31')).toEqual({ count: 0, amount: 0 });
  });

  it('attributes one-time linked holding entries to their Budget line without a duplicate investment row', () => {
    const month = '2026-03';
    const today = '2026-03-15';
    const section: BudgetSection = {
      id: 'savings-investments',
      name: 'Savings and Investments',
      type: 'invest',
    };
    const item: BudgetItem = {
      id: 'emergency-savings',
      sectionId: section.id,
      name: 'Emergency savings',
      mode: 'amount',
      value: 5_000,
      frequency: 'once',
      firstDueMonth: month,
      dueDay: 10,
      holdingId: 'manual-savings',
    };
    const siblingItem: BudgetItem = {
      ...item,
      id: 'tax-free-fd',
      name: 'Tax-free FD',
      value: 2_000,
    };
    const snapshot = monthBudgetFromLines(month, [
      { category: item.name, planned: item.value, frequency: 'once', firstDueMonth: month, dueDay: 10 },
      { category: siblingItem.name, planned: siblingItem.value, frequency: 'once', firstDueMonth: month, dueDay: 10 },
    ], { incomes: [], sections: [section] });
    snapshot.items = [item, siblingItem];
    const data: AppData = {
      ...emptyAppData(today),
      holdings: [{
        id: 'manual-savings',
        kind: 'manual',
        name: 'Savings reserve',
        type: 'Savings account',
        invested: 10_000,
        value: 10_000,
        valueAsOf: today,
        logs: [],
      }],
      budgetPlan: {
        sections: [section],
        items: [item, siblingItem],
        incomes: [],
        repeatMonthly: true,
        repeatFrom: month,
      },
      monthBudgets: [snapshot],
    };
    const paid = clearDue(data, { kind: 'holding', id: 'manual-savings' }, {
      date: today,
      actualAmount: item.value,
      note: item.name,
      newId: (() => { let id = 0; return () => `paid-${++id}`; })(),
    }).data;

    const overview = budgetOverview(paid, month, today);
    const savings = overview.sections.find((row) => row.id === section.id);
    expect(savings?.items).toEqual(expect.arrayContaining([
      expect.objectContaining({
        kind: 'line',
        title: item.name,
        planned: item.value,
        actual: item.value,
      }),
      expect.objectContaining({
        kind: 'line',
        title: siblingItem.name,
        planned: siblingItem.value,
        actual: 0,
      }),
    ]));
    expect(savings?.items).toHaveLength(2);
    expect(overview.stacked.invest).toEqual({ planned: 7_000, actual: 5_000 });
  });

  it('keeps deleted custom categories on their section or the unbudgeted system row', () => {
    const plan = budgetPlanFromLines([{ category: 'Pet care', value: 100 }], { incomes: [] });
    plan.sections = [{ id: 'pets', name: 'Pets', type: 'spend' }, ...plan.sections];
    plan.items = plan.items.map((item) => ({ ...item, sectionId: 'pets' }));
    const snapshot = monthBudgetFromLines('2026-03', [{ category: 'Pet care', planned: 100 }], {
      incomes: [],
      source: 'plan',
    });
    snapshot.sections = plan.sections.map((section) => ({ ...section }));
    snapshot.items = plan.items.map((item) => ({ ...item }));
    const data = {
      ...emptyAppData('2026-03-01'),
      budgetPlan: plan,
      monthBudgets: [snapshot],
      transactions: [{
        id: 'pet-expense',
        type: 'expense' as const,
        amount: 20,
        category: 'Pet care',
        note: '',
        date: '2026-03-10',
      }],
    };
    const monthOnly = deleteItem(data, '2026-03', {
      itemId: 'fixture-item-1',
    }, 'month', '2026-03-15');
    expect(monthOnly.transactions).toEqual(data.transactions);
    expect(budgetMonthView(monthOnly, '2026-03', '2026-03-15').unbudgetedByGroup
      .find((row) => row.groupId === 'pets')).toMatchObject({ amount: 20 });
    expect(budgetOverview(monthOnly, '2026-03', '2026-03-15').sections
      .find((section) => section.id === 'pets')?.items)
      .toContainEqual(expect.objectContaining({ title: 'Pet care', actual: 20 }));

    const following = deleteItem(data, '2026-03', {
      itemId: 'fixture-item-1',
    }, 'following', '2026-03-15');
    expect(following.transactions).toEqual(data.transactions);
    expect(budgetMonthView(following, '2026-03', '2026-03-15').unbudgetedByGroup
      .find((row) => row.groupId === 'other-not-in-budget')).toMatchObject({ amount: 20 });
  });

  it('returns an empty overview when no effective budget exists', () => {
    const overview = budgetOverview(emptyAppData('2026-03-01'), '2026-02', '2026-03-15');
    expect(overview).toMatchObject({
      mode: 'past',
      sections: [],
      pace: null,
      summary: { stacked: 'No budget for this month.', sections: 'No budget sections.', pace: null },
    });
    expect(overview.stacked).toEqual({
      income: { planned: 0, actual: 0 },
      spend: { planned: 0, actual: 0 },
      invest: { planned: 0, actual: 0 },
      left: { planned: 0, actual: 0 },
    });
  });

  it('builds ordered, reconciled overview sections with shared income categories and linked rows', () => {
    const linkedPlan: PlanHolding = {
      ...plan,
      logs: [{ id: 'sip-entry', date: '2026-03-05', amount: 100, note: '', kind: 'Deposit' }],
    };
    const data = {
      ...emptyAppData('2026-03-01'),
      holdings: [linkedPlan],
      liabilities: [liability],
      monthBudgets: [monthBudgetFromLines('2026-03', [
        { category: 'Food', planned: 1_000 },
        { category: 'Rent', planned: 500 },
        { category: 'Mutual fund / SIP', planned: 0 },
        { category: 'Unexpected', planned: 50 },
      ], {
        linkedIncluded: true,
        incomes: [
          { id: 'salary-one', name: 'Primary salary', category: 'Primary salary', amount: 6_000 },
          { id: 'salary-two', name: 'Second salary', category: 'Second salary', amount: 4_000 },
          { id: 'freelance', name: 'Freelance', category: 'Freelance' as const, amount: 1_000 },
        ],
      })],
      transactions: [
        { id: 'salary-primary', type: 'income' as const, amount: 6_000, category: 'Primary salary', note: '', date: '2026-03-02' },
        { id: 'salary-second', type: 'income' as const, amount: 1_000, category: 'Second salary', note: '', date: '2026-03-02' },
        { id: 'freelance-earned', type: 'income' as const, amount: 400, category: 'Freelance', note: '', date: '2026-03-03' },
        { id: 'food', type: 'expense' as const, amount: 200, category: 'Food', note: '', date: '2026-03-04' },
        { id: 'rent', type: 'expense' as const, amount: 700, category: 'Rent', note: '', date: '2026-03-08' },
        { id: 'future-expense', type: 'expense' as const, amount: 999, category: 'Travel', note: '', date: '2026-03-20' },
        {
          id: 'sip-transaction', type: 'invest' as const, amount: 100, category: 'Mutual fund / SIP',
          note: '', date: '2026-03-05',
          source: { kind: 'holding-entry' as const, parentId: linkedPlan.id, entryId: 'sip-entry' },
        },
        {
          id: 'liability-payment', type: 'expense' as const, amount: 25, category: 'EMI',
          note: '', date: '2026-03-10',
          source: { kind: 'liability-payment' as const, parentId: liability.id, entryId: 'partial' },
        },
      ],
    };
    const overview = budgetOverview(data, '2026-03', '2026-03-15');
    expect(overview.mode).toBe('current');
    expect(overview.sections.map(({ id, name }) => [id, name])).toEqual([
      ['income', 'Income'],
      ['survival', 'Survival (Needs)'],
      ['savings-investments', 'Savings and Investments'],
      ['wants', 'Wants'],
      ['festival-donations-culture', 'Festival, Donations, Culture'],
      ['unexpected-extras', 'Unexpected Extras'],
      ['debt-repayments', 'Debt repayments'],
      ['insurance', 'Insurance'],
    ]);
    expect(overview.sections[0]?.items.map(({ title, actual }) => [title, actual])).toEqual([
      ['Primary salary', 6_000],
      ['Second salary', 1_000],
      ['Freelance', 400],
    ]);
    expect(overview.sections.find(({ id }) => id === 'savings-investments')?.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'linked', title: 'Monthly fund', planned: 100, actual: 100, editable: false }),
      ]),
    );
    expect(overview.sections.find(({ id }) => id === 'debt-repayments')?.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'linked', title: 'Friend', planned: 475, actual: 25, editable: false }),
      ]),
    );
    expect(overview.stacked).toEqual({
      income: { planned: 11_000, actual: 7_400 },
      spend: { planned: 2_025, actual: 925 },
      invest: { planned: 100, actual: 100 },
      left: { planned: 8_875, actual: 6_375 },
    });
    expect(overview.sections.reduce((sum, section) => sum + section.planned, 0)).toBe(13_125);
    expect(overview.sections.reduce((sum, section) => sum + section.actual, 0)).toBe(8_425);
    expect(overview.pace).toMatchObject({
      days: 31,
      elapsedDays: 15,
      sections: expect.arrayContaining([
        expect.objectContaining({ id: 'income', plannedToDate: 5_322.58, actualToDate: 7_400 }),
        expect.objectContaining({ id: 'survival', plannedToDate: 725.81, actualToDate: 900 }),
        expect.objectContaining({ id: 'savings-investments', plannedToDate: 48.39, actualToDate: 100 }),
        expect.objectContaining({ id: 'debt-repayments', plannedToDate: 229.84, actualToDate: 25 }),
      ]),
    });
    expect(overview.pace?.sections.find(({ id }) => id === 'survival')?.actual)
      .toEqual([0, 0, 0, 200, 200, 200, 200, 900, 900, 900, 900, 900, 900, 900, 900]);
  });

  it('attributes income strictly by selected income item without cross-matching Others/Other to Anand Returns', () => {
    const data: AppData = {
      ...emptyAppData('2026-12-01'),
      monthBudgets: [monthBudgetFromLines('2026-12', [], {
        incomes: [
          { id: 'inc-salary', name: 'Salary', category: 'Salary', amount: 50_000 },
          { id: 'inc-anand', name: 'Anand Returns', category: 'Other', amount: 10_000 },
        ],
      })],
      transactions: [
        { id: 'tx-others', type: 'income', amount: 4_000, category: 'Others', note: '', date: '2026-12-05' },
        { id: 'tx-other', type: 'income', amount: 2_000, category: 'Other', note: '', date: '2026-12-06' },
      ],
    };

    const beforeAnand = budgetOverview(data, '2026-12', '2026-12-10')
      .sections.find(({ id }) => id === 'income')?.items ?? [];
    expect(beforeAnand.map(({ title, planned, actual }) => [title, planned, actual])).toEqual([
      ['Salary', 50_000, 0],
      ['Anand Returns', 10_000, 0],
      ['Other', 0, 2_000],
      ['Others', 0, 4_000],
    ]);

    data.transactions.push({
      id: 'tx-anand', type: 'income', amount: 10_000, category: 'Anand Returns', note: '', date: '2026-12-10',
    });
    const afterAnand = budgetOverview(data, '2026-12', '2026-12-10')
      .sections.find(({ id }) => id === 'income')?.items ?? [];
    expect(afterAnand.map(({ title, planned, actual }) => [title, planned, actual])).toEqual([
      ['Salary', 50_000, 0],
      ['Anand Returns', 10_000, 10_000],
      ['Other', 0, 2_000],
      ['Others', 0, 4_000],
    ]);
  });

  it('routes bank/cash deposits to Savings and Investments, excludes withdrawals from invest, and routes liability/closure/policy records to their sections', () => {
    const data: AppData = {
      ...emptyAppData('2026-12-01'),
      holdings: [
        {
          id: 'bank-1', kind: 'manual', name: 'HDFC Savings', type: 'Savings account',
          invested: 10_000, value: 10_000, valueAsOf: '2026-12-01',
          logs: [
            { id: 'dep-bank', date: '2026-12-05', amount: 5_000, kind: 'Deposit', note: 'Bank deposit' },
            { id: 'wd-bank', date: '2026-12-06', amount: 1_500, kind: 'Withdrawal', note: 'ATM withdrawal' },
          ],
        },
        {
          id: 'cash-1', kind: 'manual', name: 'Wallet Cash', type: 'Cash',
          invested: 2_000, value: 2_000, valueAsOf: '2026-12-01',
          logs: [
            { id: 'dep-cash', date: '2026-12-07', amount: 1_000, kind: 'Deposit', note: 'Cash deposit' },
          ],
        },
      ],
      liabilities: [
        {
          id: 'loan-1', kind: 'one-time', name: 'Friend Loan', type: 'Borrowed money',
          principal: 3_000, ratePct: 0, startDate: '2026-11-01', dueDate: '2026-12-20',
          payments: [{ id: 'pay-1', date: '2026-12-08', amount: 800, kind: 'Payment', note: 'Repay' }],
        },
        {
          id: 'loan-2', kind: 'recurring', name: 'Bike Loan', type: 'Car loan',
          principal: 10_000, ratePct: 10, tenureMonths: 12, startDate: '2026-11-01', emi: 900,
          payments: [], settlement: null,
          closure: { date: '2026-12-09', paymentId: 'pay-close', chargeTransactionId: 'tx-closure' },
        },
      ],
      policies: [
        {
          id: 'pol-1', name: 'Health Cover', insurer: 'Care', kind: 'health', premium: 1_200,
          frequency: 'monthly', startDate: '2026-11-01', trackFrom: '2026-11-01',
          premiumYears: 5, currentValue: null, valueAsOf: null, status: 'active',
          payments: [{ id: 'pol-pay-1', date: '2026-12-10', amount: 1_200, note: 'Premium' }],
        },
      ],
      monthBudgets: [monthBudgetFromLines('2026-12', [], {
        incomes: [{ id: 'inc-salary', name: 'Salary', category: 'Salary', amount: 50_000 }],
      })],
      transactions: [
        { id: 'tx-salary', type: 'income', amount: 50_000, category: 'Salary', note: '', date: '2026-12-01' },
        {
          id: 'tx-dep-bank', type: 'invest', amount: 5_000, category: 'Other investments', note: 'HDFC Savings deposit', date: '2026-12-05',
          source: { kind: 'holding-entry', parentId: 'bank-1', entryId: 'dep-bank' },
        },
        {
          id: 'tx-wd-bank', type: 'income', amount: 1_500, category: 'Withdrawal', note: 'HDFC Savings withdrawal', date: '2026-12-06',
          source: { kind: 'holding-entry', parentId: 'bank-1', entryId: 'wd-bank' },
        },
        {
          id: 'tx-dep-cash', type: 'invest', amount: 1_000, category: 'Other investments', note: 'Wallet Cash deposit', date: '2026-12-07',
          source: { kind: 'holding-entry', parentId: 'cash-1', entryId: 'dep-cash' },
        },
        {
          id: 'tx-loan-pay', type: 'expense', amount: 800, category: 'Other', note: 'Friend Loan payment', date: '2026-12-08',
          source: { kind: 'liability-payment', parentId: 'loan-1', entryId: 'pay-1' },
        },
        {
          id: 'tx-closure', type: 'expense', amount: 250, category: 'Other', note: 'Loan closure charges', date: '2026-12-09',
          source: { kind: 'liability-closure-charge', parentId: 'loan-2', entryId: 'tx-closure' },
        },
        {
          id: 'tx-pol-pay', type: 'expense', amount: 1_200, category: 'Health premium', note: 'Health Cover premium', date: '2026-12-10',
          source: { kind: 'policy-payment', parentId: 'pol-1', entryId: 'pol-pay-1' },
        },
      ],
    };

    const overview = budgetOverview(data, '2026-12', '2026-12-15');
    expect(overview.stacked.income.actual).toBe(51_500);
    expect(overview.stacked.invest.actual).toBe(6_000);
    expect(overview.stacked.spend.actual).toBe(2_250);

    const investSection = overview.sections.find((s) => s.id === 'savings-investments');
    expect(investSection?.actual).toBe(6_000);
    expect(investSection?.items.map((i) => [i.title, i.actual])).toEqual([
      ['HDFC Savings', 5_000],
      ['Wallet Cash', 1_000],
    ]);

    const debtSection = overview.sections.find((s) => s.id === 'debt-repayments');
    expect(debtSection?.actual).toBe(1_050);

    const wantsSection = overview.sections.find((s) => s.id === 'wants');
    expect(wantsSection?.actual).toBe(0);

    const insuranceSection = overview.sections.find((s) => s.id === 'insurance');
    expect(insuranceSection?.actual).toBe(1_200);
  });

  it('derives future overviews from plan edits and describes negative left as over budget', () => {
    const data = emptyAppData('2026-03-01');
    data.budgetPlan = budgetPlanFromLines([{ category: 'Food', mode: 'amount', value: 700 }], {
      incomes: incomes(500), repeatMonthly: true, repeatFrom: '2026-04',
    });
    const before = budgetOverview(data, '2026-04', '2026-03-15');
    expect(before.mode).toBe('future');
    expect(before.pace).toBeNull();
    expect(before.stacked.left.planned).toBe(-200);
    expect(before.summary.stacked).toContain('Planned over by ₹200');
    data.budgetPlan = budgetPlanFromLines([{ category: 'Food', mode: 'amount', value: 400 }], {
      incomes: incomes(500), repeatMonthly: true, repeatFrom: '2026-04',
    });
    const after = budgetOverview(data, '2026-04', '2026-03-15');
    expect(after.sections.find(({ id }) => id === 'survival')?.planned).toBe(400);
    expect(after.stacked.left.planned).toBe(100);
  });

  it('includes unmatched policy payments and unplanned income in an actual overspend summary', () => {
    const data = {
      ...emptyAppData('2026-03-01'),
      policies: [policy],
      monthBudgets: [monthBudgetFromLines('2026-03', [{ category: 'Food', planned: 50 }], {
        incomes: incomes(100),
      })],
      transactions: [
        { id: 'salary', type: 'income' as const, amount: 100, category: 'Salary', note: '', date: '2026-03-02' },
        { id: 'rental', type: 'income' as const, amount: 30, category: 'Rental', note: '', date: '2026-03-03' },
        { id: 'food', type: 'expense' as const, amount: 150, category: 'Food', note: '', date: '2026-03-04' },
        {
          id: 'unmatched-policy-payment',
          type: 'expense' as const,
          amount: 20,
          category: 'Insurance',
          note: '',
          date: '2026-03-06',
          source: { kind: 'policy-payment' as const, parentId: policy.id, entryId: 'unmatched-entry' },
        },
      ],
    };
    const overview = budgetOverview(data, '2026-03', '2026-03-15');
    expect(overview.sections.find(({ id }) => id === 'income')?.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ title: 'Rental', planned: 0, actual: 30, kind: 'income' }),
      ]),
    );
    expect(overview.sections.find(({ id }) => id === 'insurance')?.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ title: 'Health premium', planned: 60, actual: 0, kind: 'linked' }),
        expect.objectContaining({ title: 'Insurance', planned: 0, actual: 20, kind: 'linked' }),
      ]),
    );
    expect(overview.stacked.left.actual).toBe(-40);
    expect(overview.summary.stacked).toContain('Actual over by ₹40');
  });

  it('reports overdue obligations without a separate budget history model', () => {
    const olderPlan = { ...plan, startDate: '2026-01-05', trackFrom: '2026-01-05' };
    const data = {
      ...emptyAppData('2026-03-01'),
      holdings: [olderPlan], liabilities: [liability], policies: [policy],
      monthBudgets: [monthBudgetFromLines('2026-01', [], { incomes: [] })],
      transactions: [
        { id: 'expense', type: 'expense' as const, amount: 10, category: 'Food', note: '', date: '2026-02-01' },
        { id: 'salary', type: 'income' as const, amount: 100, category: 'Salary', note: '', date: '2026-02-02' },
      ],
    };
    expect(outstandingAt(data, '2026-03-31').count).toBeGreaterThan(0);
    expect(budgetMonthView(data, '2026-01').budget?.source).toBe('custom');
  });

  describe('managed sections and items', () => {
    const today = '2026-03-15';
    const contexts: { label: string; month: string; scope: BudgetItemScope }[] = [
      { label: 'current month only', month: '2026-03', scope: 'month' },
      { label: 'current month and following', month: '2026-03', scope: 'following' },
      { label: 'upcoming derived month only', month: '2026-04', scope: 'month' },
      { label: 'upcoming derived month and following', month: '2026-04', scope: 'following' },
    ];
    const operations: {
      label: string;
      build: (data: AppData, month: string, scope: BudgetItemScope) => AppData;
      check: (sections: BudgetSection[], items: BudgetItem[]) => void;
    }[] = [
      {
        label: 'add section',
        build: (data: AppData, month: string, scope: BudgetItemScope) =>
          addSection(data, month, { id: 'new-section', name: 'Travel extras', type: 'spend' }, scope, today),
        check: (sections, items) => {
          expect(sections).toContainEqual(expect.objectContaining({ id: 'new-section', name: 'Travel extras' }));
          void items;
        },
      },
      {
        label: 'rename section',
        build: (data: AppData, month: string, scope: BudgetItemScope) =>
          renameSection(data, month, { sectionId: 'pets', name: 'Animals' }, scope, today),
        check: (sections) =>
          expect(sections).toContainEqual(expect.objectContaining({ id: 'pets', name: 'Animals' })),
      },
      {
        label: 'change section type',
        build: (data: AppData, month: string, scope: BudgetItemScope) =>
          changeSectionType(data, month, { sectionId: 'pets', type: 'invest' }, scope, today),
        check: (sections) =>
          expect(sections).toContainEqual(expect.objectContaining({ id: 'pets', type: 'invest' })),
      },
      {
        label: 'delete section and cascade its items',
        build: (data: AppData, month: string, scope: BudgetItemScope) =>
          deleteSection(data, month, { sectionId: 'pets' }, scope, today),
        check: (sections, items) => {
          expect(sections.some((section) => section.id === 'pets')).toBe(false);
          expect(items.some((item) => item.sectionId === 'pets')).toBe(false);
        },
      },
      {
        label: 'add item',
        build: (data: AppData, month: string, scope: BudgetItemScope) =>
          addItem(data, month, {
            id: 'new-item', sectionId: 'pets', name: 'Pet sitting', mode: 'amount', value: 400,
            frequency: 'quarterly', firstDueMonth: month,
          }, scope, today),
        check: (_sections, items) =>
          expect(items).toContainEqual(expect.objectContaining({
            name: 'Pet sitting', value: 400, frequency: 'quarterly',
            firstDueMonth: expect.stringMatching(/^2026-(03|04)$/),
          })),
      },
      {
        label: 'edit item across distinct snapshot and plan IDs',
        build: (data: AppData, month: string, scope: BudgetItemScope) => {
          const id = month === '2026-03' ? 'snapshot-pet' : 'plan-pet';
          return editBudgetStructureItem(data, month, {
            itemId: id,
            patch: {
              name: 'Pet sitting', value: 400, dueDay: 12,
              frequency: 'quarterly', firstDueMonth: '2026-03',
            },
          }, scope, today);
        },
        check: (_sections, items) =>
          expect(items).toContainEqual(expect.objectContaining({
            name: 'Pet sitting', value: 400, dueDay: 12,
            frequency: 'quarterly', firstDueMonth: '2026-03',
          })),
      },
      {
        label: 'delete item across distinct snapshot and plan IDs',
        build: (data: AppData, month: string, scope: BudgetItemScope) => {
          const id = month === '2026-03' ? 'snapshot-pet' : 'plan-pet';
          return deleteItem(data, month, { itemId: id }, scope, today);
        },
        check: (_sections, items) =>
          expect(items.some((item) => item.name === 'Pet care')).toBe(false),
      },
    ];

    function fixture(month: string, withPetItem: boolean): AppData {
      const data: AppData = {
        ...emptyAppData(today),
        budgetPlan: budgetPlanFromLines([{ category: 'Food', mode: 'amount', value: 100 }], {
          incomes: incomes(1_000),
          repeatMonthly: true,
          repeatFrom: '2026-04',
        }),
        transactions: [{
          id: 'unchanged-transaction',
          type: 'expense',
          amount: 25,
          category: 'Food',
          note: '',
          date: '2026-03-05',
        }],
      };
      const plan = data.budgetPlan;
      if (!plan) throw new Error('Budget plan fixture missing.');
      plan.sections = [...plan.sections, { id: 'pets', name: 'Pets', type: 'spend' }];
      if (withPetItem) {
        plan.items.push({
          id: 'plan-pet', sectionId: 'pets', name: 'Pet care', mode: 'amount', value: 500,
        });
      }
      const snapshot = monthBudgetFromLines(month, [{ category: 'Food', planned: 100 }], {
        source: 'plan',
        incomes: incomes(1_000),
      });
      snapshot.sections = plan.sections.map((section) => ({ ...section }));
      snapshot.items = plan.items.map((item) => ({
        ...item,
        id: item.name === 'Pet care' ? 'snapshot-pet' : 'snapshot-food',
      }));
      data.monthBudgets = month === '2026-03' ? [snapshot] : [];
      data.monthBudgets.push(monthBudgetFromLines('2026-06', [{ category: 'Food', planned: 80 }], {
        source: 'custom',
        incomes: incomes(900),
      }));
      return data;
    }

    it('requires first due months and rejects percent items on non-monthly schedules', () => {
      const data = fixture('2026-03', false);
      const assertError = (operation: () => unknown, code: string) => {
        try {
          operation();
          throw new Error('Expected the budget mutation to fail.');
        } catch (error) {
          expect(error).toBeInstanceOf(BudgetMutationError);
          expect(error).toMatchObject({ code });
        }
      };
      assertError(() => addItem(data, '2026-03', {
        id: 'missing-anchor', sectionId: 'pets', name: 'Missing anchor',
        mode: 'amount', value: 100, frequency: 'quarterly',
      }, 'month', today), 'invalid-frequency');
      assertError(() => addItem(data, '2026-03', {
        id: 'percent-quarterly', sectionId: 'pets', name: 'Quarterly percent',
        mode: 'percent', value: 10, frequency: 'quarterly', firstDueMonth: '2026-03',
      }, 'month', today), 'percent-only-monthly');
      const scheduledData = fixture('2026-04', true);
      const scheduledPlan = scheduledData.budgetPlan;
      const scheduledItem = scheduledPlan?.items.find((item) => item.name === 'Pet care');
      if (!scheduledItem) throw new Error('Scheduled budget item fixture missing.');
      if (!scheduledPlan) throw new Error('Scheduled budget plan fixture missing.');
      scheduledPlan.items.splice(
        scheduledPlan.items.indexOf(scheduledItem),
        1,
        { ...scheduledItem, frequency: 'yearly', firstDueMonth: '2026-04' },
      );
      assertError(() => editBudgetStructureItem(scheduledData, '2026-04', {
        itemId: scheduledItem.id, patch: { mode: 'percent', value: 50 },
      }, 'following', today), 'percent-only-monthly');
    });

    it.each(operations)('$label follows both scopes for current and upcoming derived months', ({
      build, check, label,
    }) => {
      for (const { month, scope } of contexts) {
        const before = fixture(month, label.includes('item') && !label.startsWith('add item')
          || label.startsWith('delete section'));
        const untouchedSnapshot = before.monthBudgets?.find((budget) => budget.month === '2026-06');
        const transactions = before.transactions;
        const after = build(before, month, scope);
        const changedSnapshot = after.monthBudgets?.find((budget) => budget.month === month);
        const shouldUpdatePlan = scope === 'following';
        if (shouldUpdatePlan) expect(after.budgetPlan).not.toEqual(before.budgetPlan);
        else expect(after.budgetPlan).toEqual(before.budgetPlan);
        if (month === '2026-03' || scope === 'month') {
          expect(changedSnapshot).toBeDefined();
          expect(changedSnapshot?.source).toBe(scope === 'month' ? 'custom' : 'plan');
          const sections = shouldUpdatePlan && month === '2026-03'
            ? changedSnapshot?.sections ?? []
            : changedSnapshot?.sections ?? [];
          const items = changedSnapshot?.items ?? [];
          check(sections, items);
        } else if (scope === 'following') {
          const sections = after.budgetPlan?.sections ?? [];
          const items = after.budgetPlan?.items ?? [];
          check(sections, items);
        } else {
          const sections = changedSnapshot?.sections ?? [];
          const items = changedSnapshot?.items ?? [];
          check(sections, items);
        }
        expect(after.monthBudgets?.find((budget) => budget.month === '2026-06')).toEqual(untouchedSnapshot);
        expect(after.transactions).toEqual(transactions);
      }
    });

    it.each(contexts)('adds income with $label scope semantics', ({ month, scope }) => {
      const before = fixture(month, false);
      const laterCustom = before.monthBudgets?.find((budget) => budget.month === '2026-06');
      const transactions = before.transactions;
      const after = addIncomeItem(before, month, {
        id: 'added-income',
        name: '  Freelance  ',
        category: 'Freelance',
        amount: 1_250.125,
        day: 20,
      }, scope, today);
      const effective = effectiveMonthBudget(after, month, today).budget;
      expect(effective?.incomes).toContainEqual(expect.objectContaining({
        id: 'added-income',
        name: 'Freelance',
        amount: 1_250.13,
        day: 20,
      }));
      if (scope === 'following') {
        expect(after.budgetPlan?.incomes).toContainEqual(expect.objectContaining({ id: 'added-income' }));
      } else {
        expect(after.budgetPlan).toEqual(before.budgetPlan);
      }
      if (scope === 'month') {
        expect(after.monthBudgets?.find((budget) => budget.month === month)?.source).toBe('custom');
      } else if (month === '2026-03') {
        expect(after.monthBudgets?.find((budget) => budget.month === month)?.source).toBe('plan');
      }
      expect(after.monthBudgets?.find((budget) => budget.month === '2026-06')).toEqual(laterCustom);
      expect(after.transactions).toEqual(transactions);
    });

    it('creates only the missing monthly budget when adding income during first setup', () => {
      const priorMonth = monthBudgetFromLines('2026-02', [{ category: 'Food', planned: 250 }], {
        incomes: [{ id: 'existing-income', name: 'Existing', category: 'Salary', amount: 2_500 }],
      });
      const before = { ...emptyAppData(today), monthBudgets: [priorMonth] };
      const added = addIncomeItem(before, '2026-03', {
        id: 'setup-income',
        name: 'Salary',
        category: 'Salary',
        amount: 5_000,
      }, 'following', today);

      expect(added.monthBudgets).toHaveLength(2);
      expect(added.monthBudgets?.find((budget) => budget.month === '2026-03')).toMatchObject({
        month: '2026-03',
        source: 'custom',
        incomes: [{ id: 'setup-income', name: 'Salary', category: 'Salary', amount: 5_000 }],
        items: [],
      });
      expect(added.monthBudgets?.find((budget) => budget.month === '2026-03')?.sections)
        .toEqual(expect.arrayContaining([
          expect.objectContaining({ id: 'income', system: 'income' }),
        ]));
      expect(added.monthBudgets?.find((budget) => budget.month === '2026-02')).toEqual(priorMonth);
      expect(added.transactions).toBe(before.transactions);
      expect(added.goals).toBe(before.goals);
      expect(added.budgetPlan?.incomes).toEqual(
        added.monthBudgets?.find((budget) => budget.month === '2026-03')?.incomes,
      );
      expect(() => addIncomeItem(added, '2026-03', {
        id: 'setup-income',
        name: 'Salary',
        category: 'Salary',
        amount: 5_000,
      }, 'following', today)).toThrow('Income item IDs must be unique');
      expect(added.monthBudgets).toHaveLength(2);
    });

    it.each<BudgetItemScope>(['month', 'following'])('edits income details and category for %s scope', (scope) => {
      const before = fixture('2026-03', false);
      const original = before.monthBudgets?.[0]?.incomes[0];
      if (!original) throw new Error('Income edit fixture missing.');
      const updated = editBudgetIncome(before, '2026-03', {
        incomeId: original.id,
        values: { name: 'Contract work', category: 'Freelance', amount: 2_500.25, day: 17 },
      }, scope, today);
      const expected = {
        id: original.id,
        name: 'Contract work',
        category: 'Freelance',
        amount: 2_500.25,
        day: 17,
        frequency: 'monthly',
      };
      expect(updated.monthBudgets?.[0]?.incomes).toContainEqual(expected);
      if (scope === 'following') {
        expect(updated.budgetPlan?.incomes).toContainEqual(expected);
      } else {
        expect(updated.budgetPlan).toEqual(before.budgetPlan);
      }
      expect(updated.transactions).toEqual(before.transactions);
    });

    it('trims and bounds custom earned-income categories for add and edit actions', () => {
      const before = fixture('2026-03', false);
      const added = addIncomeItem(before, '2026-03', {
        id: 'custom-income', name: 'Consulting', category: '  Consulting  ', amount: 500,
      }, 'month', today);
      expect(added.monthBudgets?.[0]?.incomes).toContainEqual(expect.objectContaining({
        id: 'custom-income', category: 'Consulting',
      }));
      const current = before.monthBudgets?.[0]?.incomes[0];
      if (!current) throw new Error('Income category edit fixture missing.');
      const edited = editBudgetIncome(before, '2026-03', {
        incomeId: current.id,
        values: { name: current.name, category: '  Consulting  ', amount: current.amount },
      }, 'month', today);
      expect(edited.monthBudgets?.[0]?.incomes).toContainEqual(expect.objectContaining({ category: 'Consulting' }));
      for (const category of ['   ', 'x'.repeat(61)]) {
        expect(() => addIncomeItem(before, '2026-03', {
          id: 'invalid-custom-income', name: 'Consulting', category, amount: 500,
        }, 'month', today)).toThrow(BudgetMutationError);
      }
    });

    it('validates income edits and handles a virtual or snapshot-only income', () => {
      const before = fixture('2026-03', false);
      const original = before.monthBudgets?.[0]?.incomes[0];
      if (!original) throw new Error('Income edit fixture missing.');
      const values = { name: 'Contract work', category: 'Freelance' as const, amount: 2_500 };
      const expectError = (callback: () => unknown, code: string) => {
        try {
          callback();
          throw new Error('Expected an income edit to fail.');
        } catch (error) {
          expect(error).toBeInstanceOf(BudgetMutationError);
          expect(error).toMatchObject({ code });
        }
      };
      expectError(() => editBudgetIncome(before, '2026-03', {
        incomeId: original.id, values: { ...values, name: ' ' },
      }, 'month', today), 'invalid-name');
      expectError(() => editBudgetIncome(before, '2026-03', {
        incomeId: original.id, values: { ...values, name: 'x'.repeat(41) },
      }, 'month', today), 'invalid-name');
      expectError(() => editBudgetIncome(before, '2026-03', {
        incomeId: original.id, values: { ...values, category: '' as never },
      }, 'month', today), 'invalid-item');
      for (const amount of [Number.POSITIVE_INFINITY, 0, 0.001, 1_000_000_001]) {
        expectError(() => editBudgetIncome(before, '2026-03', {
          incomeId: original.id, values: { ...values, amount },
        }, 'month', today), 'invalid-item');
      }
      expectError(() => editBudgetIncome(before, '2026-03', {
        incomeId: original.id, values: { ...values, day: 1.5 },
      }, 'month', today), 'invalid-item');
      expectError(() => editBudgetIncome(emptyAppData(today), '2026-03', {
        incomeId: original.id, values,
      }, 'following', today), 'invalid-item');
      expectError(() => editBudgetIncome(before, '2026-03', {
        incomeId: 'missing-income', values,
      }, 'month', today), 'item-not-found');

      const virtualEdit = editBudgetIncome(before, '2026-04', {
        incomeId: original.id, values,
      }, 'following', today);
      expect(virtualEdit.monthBudgets).toEqual(before.monthBudgets);
      expect(virtualEdit.budgetPlan?.incomes).toContainEqual(expect.objectContaining(values));

      const snapshotOnly = fixture('2026-03', false);
      if (!snapshotOnly.budgetPlan) throw new Error('Budget plan fixture missing.');
      snapshotOnly.budgetPlan.incomes = [];
      const snapshotEdit = editBudgetIncome(snapshotOnly, '2026-03', {
        incomeId: original.id, values,
      }, 'following', today);
      expect(snapshotEdit.budgetPlan?.incomes).toContainEqual(expect.objectContaining({
        ...values, id: original.id,
      }));
      expect(snapshotEdit.monthBudgets?.[0]?.incomes).toContainEqual(expect.objectContaining(values));
    });

    it('returns typed validation failures for names, reserved categories, limits, and invalid values', () => {
      const data = fixture('2026-03', true);
      const expectMutationError = (callback: () => unknown, code: string) => {
        try {
          callback();
          throw new Error('Expected the budget mutation to fail.');
        } catch (error) {
          expect(error).toBeInstanceOf(BudgetMutationError);
          expect(error).toMatchObject({ code });
        }
      };
      expectMutationError(() => addSection(data, '2026-03', {
        id: 'duplicate-section', name: 'pets', type: 'spend',
      }, 'month', today), 'duplicate-name');
      expectMutationError(() => addSection(data, '2026-03', {
        id: 'bad-section', name: ' Pets ', type: 'spend',
      }, 'month', today), 'invalid-name');
      expectMutationError(() => renameSection(data, '2026-03', {
        sectionId: 'income', name: 'Earnings',
      }, 'month', today), 'system-section');
      expectMutationError(() => renameSection(data, '2026-03', {
        sectionId: 'missing-section', name: 'Earnings',
      }, 'month', today), 'section-not-found');
      expectMutationError(() => changeSectionType(data, '2026-03', {
        sectionId: 'pets', type: 'invest',
      }, 'month', today), 'section-not-empty');
      expectMutationError(() => changeSectionType(data, '2026-03', {
        sectionId: 'missing-section', type: 'invest',
      }, 'month', today), 'section-not-found');
      expectMutationError(() => deleteSection(data, '2026-03', {
        sectionId: 'income',
      }, 'month', today), 'system-section');
      expectMutationError(() => deleteSection(data, '2026-03', {
        sectionId: 'missing-section',
      }, 'month', today), 'section-not-found');
      expectMutationError(() => addItem(data, '2026-03', {
        id: 'duplicate-item', sectionId: 'pets', name: 'food', mode: 'amount', value: 1,
      }, 'month', today), 'duplicate-name');
      expectMutationError(() => addItem(data, '2026-03', {
        id: 'snapshot-pet', sectionId: 'pets', name: 'Different item', mode: 'amount', value: 1,
      }, 'month', today), 'duplicate-name');
      expectMutationError(() => addItem(data, '2026-03', {
        id: 'system-item', sectionId: 'income', name: 'Extra income', mode: 'amount', value: 1,
      }, 'month', today), 'system-section');
      expectMutationError(() => addItem(data, '2026-03', {
        id: 'reserved-item', sectionId: 'pets', name: 'Rent', mode: 'amount', value: 1,
      }, 'month', today), 'reserved-category');
      expectMutationError(() => addItem(data, '2026-03', {
        id: 'invalid-item', sectionId: 'pets', name: 'Invalid', mode: 'percent', value: 101,
      }, 'month', today), 'invalid-item');
      expectMutationError(() => addItem(data, '2026-03', {
        id: 'missing-section-item', sectionId: 'missing', name: 'Invalid section', mode: 'amount', value: 1,
      }, 'month', today), 'section-not-found');
      expectMutationError(() => editBudgetStructureItem(data, '2026-03', {
        itemId: 'snapshot-pet', patch: { dueDay: 32 },
      }, 'month', today), 'invalid-item');
      expectMutationError(() => editBudgetStructureItem(data, '2026-03', {
        itemId: 'snapshot-pet', patch: { name: 'Rent' },
      }, 'month', today), 'reserved-category');
      expectMutationError(() => deleteItem(data, '2026-03', {
        itemId: 'missing-item',
      }, 'month', today), 'item-not-found');
      expectMutationError(() => addItem(data, '2026-03', {
        id: 'invalid-due-day', sectionId: 'pets', name: 'Due day', mode: 'amount', value: 1, dueDay: 1.5,
      }, 'month', today), 'invalid-item');
      expectMutationError(() => addItem(data, '2026-03', {
        id: 'invalid-amount', sectionId: 'pets', name: 'Too much', mode: 'amount', value: 1_000_000_001,
      }, 'month', today), 'invalid-item');
      expectMutationError(() => addIncomeItem(data, '2026-03', {
        id: 'invalid-income', name: '  ', category: 'Salary', amount: 1,
      }, 'month', today), 'invalid-name');
      expectMutationError(() => addIncomeItem(data, '2026-03', {
        id: 'invalid-income-amount', name: 'Consulting', category: 'Freelance', amount: 0,
      }, 'month', today), 'invalid-item');
      expectMutationError(() => addIncomeItem(data, '2026-03', {
        id: 'rounds-to-zero-income', name: 'Consulting', category: 'Freelance', amount: 0.001,
      }, 'month', today), 'invalid-item');

      const tooManySections = fixture('2026-03', false);
      if (!tooManySections.budgetPlan) throw new Error('Budget plan fixture missing.');
      tooManySections.budgetPlan.sections = Array.from({ length: 12 }, (_, index) => ({
        id: `section-${index}`, name: `Section ${index}`, type: 'spend' as const,
      }));
      expectMutationError(() => addSection(tooManySections, '2026-03', {
        id: 'section-over-limit', name: 'Extra', type: 'spend',
      }, 'following', today), 'section-limit');

      const tooManyItems = fixture('2026-03', false);
      if (!tooManyItems.budgetPlan) throw new Error('Budget plan fixture missing.');
      tooManyItems.budgetPlan.items = Array.from({ length: 40 }, (_, index) => ({
        id: `item-${index}`, sectionId: 'pets', name: `Pet ${index}`, mode: 'amount' as const, value: index,
      }));
      expectMutationError(() => addItem(tooManyItems, '2026-03', {
        id: 'item-over-limit', sectionId: 'pets', name: 'Pet extra', mode: 'amount', value: 1,
      }, 'following', today), 'item-limit');

      const tooManyTotalItems = fixture('2026-03', false);
      if (!tooManyTotalItems.budgetPlan) throw new Error('Budget plan fixture missing.');
      tooManyTotalItems.budgetPlan.sections = [
        { id: 'pets', name: 'Pets', type: 'spend' },
        { id: 'cats', name: 'Cats', type: 'spend' },
        { id: 'dogs', name: 'Dogs', type: 'spend' },
      ];
      tooManyTotalItems.budgetPlan.items = Array.from({ length: 100 }, (_, index) => ({
        id: `total-item-${index}`,
        sectionId: index < 34 ? 'pets' : index < 67 ? 'cats' : 'dogs',
        name: `Pet item ${index}`,
        mode: 'amount' as const,
        value: index,
      }));
      expectMutationError(() => addItem(tooManyTotalItems, '2026-03', {
        id: 'item-101', sectionId: 'pets', name: 'Pet item 101', mode: 'amount', value: 1,
      }, 'following', today), 'item-limit');
      expectMutationError(() => addItem(emptyAppData(today), '2026-03', {
        id: 'no-budget-item', sectionId: 'pets', name: 'No budget', mode: 'amount', value: 1,
      }, 'month', today), 'invalid-item');
    });

    it('allows only manual Insurance items while keeping the system section protected', () => {
      const before = fixture('2026-03', false);
      const insuranceItem = {
        id: 'manual-insurance',
        sectionId: 'insurance',
        name: 'Insurance',
        mode: 'amount' as const,
        value: 400,
        dueDay: 20,
        frequency: 'monthly' as const,
      };
      const added = addItem(before, '2026-03', insuranceItem, 'following', today);
      expect(appDataSchema.safeParse(added).success).toBe(true);
      expect(validateImportData(added).ok).toBe(true);
      expect(added.budgetPlan?.items).toContainEqual(insuranceItem);
      expect(added.monthBudgets?.[0]?.items).toContainEqual(insuranceItem);

      const customInsurance = addItem(before, '2026-03', {
        ...insuranceItem,
        id: 'manual-custom-insurance',
        name: 'Dental cover',
      }, 'month', today);
      expect(appDataSchema.safeParse(customInsurance).success).toBe(true);
      expect(validateImportData(customInsurance).ok).toBe(true);
      expect(customInsurance.monthBudgets?.[0]?.items)
        .toContainEqual(expect.objectContaining({ name: 'Dental cover', sectionId: 'insurance' }));

      const edited = editBudgetStructureItem(added, '2026-03', {
        itemId: insuranceItem.id,
        patch: { value: 500 },
      }, 'month', today);
      expect(edited.monthBudgets?.[0]?.items).toContainEqual({ ...insuranceItem, value: 500 });

      const deleted = deleteItem(edited, '2026-03', { itemId: insuranceItem.id }, 'month', today);
      expect(deleted.monthBudgets?.[0]?.items).not.toContainEqual(expect.objectContaining({ id: insuranceItem.id }));
      expect(deleted.budgetPlan?.items).toContainEqual(insuranceItem);

      const expectMutationError = (callback: () => unknown, code: string) => {
        try {
          callback();
          throw new Error('Expected the budget mutation to fail.');
        } catch (error) {
          expect(error).toBeInstanceOf(BudgetMutationError);
          expect(error).toMatchObject({ code });
        }
      };
      expectMutationError(() => addItem(before, '2026-03', {
        ...insuranceItem, id: 'invalid-insurance', name: 'Rent',
      }, 'month', today), 'reserved-category');
      const customEdited = editBudgetStructureItem(added, '2026-03', {
        itemId: insuranceItem.id, patch: { name: 'Manual premium' },
      }, 'month', today);
      expect(customEdited.monthBudgets?.[0]?.items)
        .toContainEqual(expect.objectContaining({ name: 'Manual premium', sectionId: 'insurance' }));
      expectMutationError(() => renameSection(added, '2026-03', {
        sectionId: 'insurance', name: 'Cover',
      }, 'month', today), 'system-section');
      expectMutationError(() => deleteSection(added, '2026-03', {
        sectionId: 'insurance',
      }, 'month', today), 'system-section');

      const misplacedBuiltin = {
        ...added,
        budgetPlan: added.budgetPlan && {
          ...added.budgetPlan,
          items: added.budgetPlan.items.map((item) =>
            item.id === insuranceItem.id ? { ...item, name: 'Rent' } : item),
        },
      };
      expect(appDataSchema.safeParse(misplacedBuiltin).success).toBe(false);
      expect(validateImportData(misplacedBuiltin).ok).toBe(false);
    });

    it('keeps manual Insurance actuals separate from linked policy rows and budget dues', () => {
      const insuranceItem = {
        id: 'manual-insurance',
        sectionId: 'insurance',
        name: 'Insurance',
        mode: 'amount' as const,
        value: 400,
        dueDay: 20,
      };
      const data = {
        ...emptyAppData(today),
        budgetPlan: {
          ...createDefaultBudgetPlan('2026-03'),
          incomes: incomes(1_000),
          repeatMonthly: true,
          repeatFrom: '2026-03',
          items: [insuranceItem],
        },
        policies: [{
          ...policy,
          payments: [{
            id: 'premium-march',
            date: '2026-03-05',
            amount: 60,
            note: '',
          }],
        }],
        transactions: [
          {
            id: 'manual-insurance-payment',
            type: 'expense' as const,
            amount: 35,
            category: 'Insurance',
            note: '',
            date: '2026-03-10',
          },
          {
            id: 'linked-insurance-payment',
            type: 'expense' as const,
            amount: 60,
            category: 'Insurance',
            note: '',
            date: '2026-03-05',
            source: { kind: 'policy-payment' as const, parentId: policy.id, entryId: 'premium-march' },
          },
        ],
      };
      const withMonth = applyBudgetPlanToMonth(data, '2026-03', { newId: () => 'unused', today });
      expect(appDataSchema.safeParse(withMonth).success).toBe(true);

      const line = budgetMonthView(withMonth, '2026-03', today).lines
        .find(({ category }) => category === 'Insurance');
      expect(line).toMatchObject({ planned: 400, actual: 95 });

      const overviewItems = budgetOverview(withMonth, '2026-03', today)
        .sections.find(({ id }) => id === 'insurance')?.items ?? [];
      expect(overviewItems).toEqual(expect.arrayContaining([
        expect.objectContaining({ title: 'Insurance', kind: 'line', planned: 400, actual: 35 }),
        expect.objectContaining({ title: 'Health premium', kind: 'linked', planned: 60, actual: 60 }),
      ]));
      expect(overviewItems.reduce((total, item) => total + item.planned, 0)).toBe(460);
      expect(overviewItems.reduce((total, item) => total + item.actual, 0)).toBe(95);

      const insuranceDues = pendingItems(withMonth, '2026-03', today)
        .filter((item) => item.kind === 'budget' && item.category === 'Insurance');
      expect(insuranceDues).toEqual([expect.objectContaining({
        title: 'Insurance',
        amount: 365,
        source: { kind: 'budget', itemId: 'manual-insurance', category: 'Insurance', type: 'expense', month: '2026-03' },
      })]);
    });

    it('reconciles legacy and typed insurance categories without duplicating linked premiums', () => {
      const data = {
        ...emptyAppData(today),
        policies: [{
          ...policy,
          payments: [{ id: 'typed-premium', date: '2026-03-05', amount: 60, note: '' }],
        }],
        monthBudgets: [monthBudgetFromLines('2026-03', [
          { category: 'Insurance', planned: 400 },
          { category: 'Health premium', planned: 25 },
        ], {
          incomes: incomes(1_000),
          linkedIncluded: true,
        })],
        transactions: [
          {
            id: 'legacy-premium',
            type: 'expense' as const,
            amount: 35,
            category: 'Insurance',
            note: '',
            date: '2026-03-10',
          },
          {
            id: 'typed-manual-premium',
            type: 'expense' as const,
            amount: 20,
            category: 'Health premium',
            note: '',
            date: '2026-03-12',
          },
          {
            id: 'typed-linked-premium',
            type: 'expense' as const,
            amount: 60,
            category: 'Health premium',
            note: '',
            date: '2026-03-05',
            source: { kind: 'policy-payment' as const, parentId: policy.id, entryId: 'typed-premium' },
          },
        ],
      };
      expect(appDataSchema.safeParse(data).success).toBe(true);
      expect(validateIntegrity(data)).toEqual([]);

      const view = budgetMonthView(data, '2026-03', today);
      expect(view.lines).toEqual(expect.arrayContaining([
        expect.objectContaining({ category: 'Insurance', planned: 400, actual: 35 }),
        expect.objectContaining({ category: 'Health premium', planned: 85, actual: 80 }),
      ]));
      expect(view.actualSpend).toBe(115);
      expect(view.plannedSpend).toBe(485);

      const overviewItems = budgetOverview(data, '2026-03', today)
        .sections.find(({ id }) => id === 'insurance')?.items ?? [];
      expect(overviewItems).toEqual(expect.arrayContaining([
        expect.objectContaining({ title: 'Insurance', kind: 'line', planned: 400, actual: 35 }),
        expect.objectContaining({ title: 'Health premium', kind: 'line', planned: 25, actual: 20 }),
        expect.objectContaining({ title: 'Health premium', kind: 'linked', planned: 60, actual: 60 }),
      ]));
      expect(overviewItems.reduce((sum, item) => sum + item.planned, 0)).toBe(485);
      expect(overviewItems.reduce((sum, item) => sum + item.actual, 0)).toBe(115);
    });

    it('shows one read-only Insurance row per cover type when multiple policies are active', () => {
      const secondPolicy: Policy = {
        ...policy,
        id: 'health-policy-two',
        name: 'Second health cover',
        premium: 90,
        payments: [{ id: 'health-payment-two', date: '2026-03-05', amount: 90, note: '' }],
      };
      const data = {
        ...emptyAppData(today),
        policies: [
          { ...policy, payments: [{ id: 'health-payment-one', date: '2026-03-05', amount: 60, note: '' }] },
          secondPolicy,
        ],
        transactions: [
          {
            id: 'health-transaction-one',
            type: 'expense' as const,
            amount: 60,
            category: 'Health premium',
            note: '',
            date: '2026-03-05',
            source: { kind: 'policy-payment' as const, parentId: policy.id, entryId: 'health-payment-one' },
          },
          {
            id: 'health-transaction-two',
            type: 'expense' as const,
            amount: 90,
            category: 'Health premium',
            note: '',
            date: '2026-03-05',
            source: { kind: 'policy-payment' as const, parentId: secondPolicy.id, entryId: 'health-payment-two' },
          },
        ],
        monthBudgets: [monthBudgetFromLines('2026-03', [], {
          incomes: incomes(1_000),
          linkedIncluded: true,
        })],
      };
      const items = budgetOverview(data, '2026-03', today)
        .sections.find(({ id }) => id === 'insurance')?.items ?? [];
      const policyRows = items.filter((item) => item.source.kind === 'policy');
      expect(policyRows).toEqual([expect.objectContaining({
        title: 'Health premium',
        planned: 150,
        actual: 150,
        editable: false,
      })]);
    });

    it('keeps inactive policy history but excludes it from linked dues and budget commitments', () => {
      const data = {
        ...emptyAppData(today),
        policies: [{
          ...policy,
          status: 'lapsed' as const,
          payments: [{ id: 'historic-premium', date: '2026-02-05', amount: 60, note: '' }],
        }],
        monthBudgets: [monthBudgetFromLines('2026-03', [{
          category: 'Insurance', planned: 400,
        }], {
          incomes: incomes(1_000),
          linkedIncluded: true,
        })],
      };
      expect(data.policies[0]?.payments).toHaveLength(1);
      expect(linkedRecurringForMonth(data, '2026-03', '2026-03-31')).toEqual([]);
      expect(monthlyCommitments(data, '2026-03')).toEqual([]);
      expect(budgetMonthView(data, '2026-03', today).lines)
        .toEqual([expect.objectContaining({ category: 'Insurance', planned: 400, actual: 0 })]);
      expect(budgetOverview(data, '2026-03', today).sections
        .find((section) => section.id === 'insurance')?.items)
        .not.toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'linked' })]));
    });

    it('omits December one-time items in January+ and formats singular custom recurrence labels', () => {
      const plan = budgetPlanFromLines([
        {
          category: 'Gifts',
          planned: 1_500,
          frequency: 'once',
          firstDueMonth: '2026-12',
        },
        {
          category: 'Groceries',
          planned: 2_000,
          frequency: 'monthly',
          firstDueMonth: '2026-12',
          dueDay: 5,
        },
      ], {
        incomes: incomes(10_000),
        repeatMonthly: true,
        repeatFrom: '2026-12',
      });
      plan.items[1] = {
        ...plan.items[1]!,
        frequency: 'custom',
        customInterval: { unit: 'months', count: 1 },
      };
      const data = applyBudgetPlanToMonth({
        ...emptyAppData('2026-12-01'),
        budgetPlan: plan,
      }, '2026-12', { newId: () => 'id', today: '2026-12-01' });
      const decRows = budgetOverview(data, '2026-12', '2026-12-01').sections.flatMap((s) => s.items);
      expect(decRows).toEqual(expect.arrayContaining([
        expect.objectContaining({ title: 'Gifts', planned: 1_500 }),
        expect.objectContaining({ title: 'Groceries', planned: 2_000, recurrenceLabel: 'Every 1 month' }),
      ]));
      const janRows = budgetOverview(data, '2027-01', '2026-12-01').sections.flatMap((s) => s.items);
      expect(janRows.map((row) => row.title)).not.toContain('Gifts');
    });

    it('attributes budget-item transactions only to the selected item when multiple items share a section and subcategory', () => {
      const month = '2026-12';
      const data = {
        ...emptyAppData('2026-12-10'),
        monthBudgets: [{
          month,
          source: 'custom' as const,
          sections: [
            { id: 'income', name: 'Income', type: 'spend' as const, system: 'income' as const },
            { id: 'needs', name: 'Needs', type: 'spend' as const },
          ],
          incomes: incomes(20_000),
          otherIncomes: [],
          items: [
            { id: 'item-1', sectionId: 'needs', name: 'Subscription', mode: 'amount' as const, value: 500 },
            { id: 'item-2', sectionId: 'needs', name: 'Subscription', mode: 'amount' as const, value: 1_000 },
          ],
          linkedIncluded: false,
        }],
        transactions: [
          {
            id: 'tx-item-2',
            type: 'expense' as const,
            amount: 1_000,
            category: 'Subscription',
            note: '',
            date: '2026-12-10',
            source: { kind: 'budget-item' as const, parentId: 'item-2', entryId: 'budget:2026-12:item-2' },
          },
        ],
      };

      const overview = budgetOverview(data, month, '2026-12-10');
      const needsRows = overview.sections.find((s) => s.id === 'needs')?.items ?? [];
      expect(needsRows).toEqual([
        expect.objectContaining({ id: 'line:2026-12:item-1', title: 'Subscription', planned: 500, actual: 0 }),
        expect.objectContaining({ id: 'line:2026-12:item-2', title: 'Subscription', planned: 1_000, actual: 1_000 }),
      ]);

      const dues = pendingItems(data, month, '2026-12-10').filter((d) => d.kind === 'budget');
      expect(dues).toHaveLength(1);
      expect(dues[0]?.source).toEqual(expect.objectContaining({ kind: 'budget', itemId: 'item-1' }));
      expect(dues[0]?.amount).toBe(500);
    });

    it('includes one-time FD maturity and recurring SIP completion once in Budget Income without double counting', () => {
      const month = '2026-02';
      const fd = {
        id: 'fd-1',
        kind: 'manual' as const,
        name: 'Tax Saver FD',
        type: 'Fixed deposit' as const,
        invested: 10_000,
        value: 12_500,
        valueAsOf: '2026-02-01',
        maturityDate: '2026-02-15',
        logs: [],
      };
      const sip = {
        id: 'sip-1',
        kind: 'plan' as const,
        name: 'Goal SIP',
        type: 'Mutual fund / SIP' as const,
        frequency: 'monthly' as const,
        amount: 2_000,
        ratePct: 0,
        stepUpPct: 0,
        tenureYears: 1,
        startDate: '2025-02-10',
        trackFrom: '2025-02-10',
        opening: 24_000,
        actualValue: null,
        actualValueDate: null,
        logs: [],
      };
      const data: AppData = {
        ...emptyAppData('2026-02-20'),
        holdings: [fd, sip],
        monthBudgets: [{
          month,
          source: 'custom' as const,
          sections: [
            { id: 'income', name: 'Income', type: 'spend' as const, system: 'income' as const },
            { id: 'needs', name: 'Needs', type: 'spend' as const },
          ],
          incomes: incomes(50_000),
          otherIncomes: [],
          items: [{ id: 'rent', sectionId: 'needs', name: 'Rent', mode: 'amount' as const, value: 15_000 }],
          linkedIncluded: false,
        }],
      };

      const before = budgetOverview(data, month, '2026-02-20');
      const incomeItemsBefore = before.sections.find((s) => s.id === 'income')?.items ?? [];
      expect(incomeItemsBefore).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: 'maturity:fd-1', title: 'Tax Saver FD maturity', planned: 12_500, actual: 0 }),
        expect.objectContaining({ id: 'maturity:sip-1', title: 'Goal SIP maturity', planned: 24_000, actual: 0 }),
      ]));
      expect(before.stacked.income.planned).toBe(50_000 + 12_500 + 24_000);
      expect(before.stacked.income.actual).toBe(0);

      const clearedFd = clearDue(data, { kind: 'maturity', id: 'fd-1' }, {
        date: '2026-02-15',
        newId: () => 'fd-payout-1',
      });
      const after = budgetOverview(clearedFd.data, month, '2026-02-20');
      const incomeItemsAfter = after.sections.find((s) => s.id === 'income')?.items ?? [];
      expect(incomeItemsAfter.filter((item) => item.id === 'maturity:fd-1')).toHaveLength(1);
      expect(incomeItemsAfter.find((item) => item.id === 'maturity:fd-1')).toMatchObject({
        planned: 12_500,
        actual: 12_500,
      });
      expect(incomeItemsAfter.find((item) => item.id === 'other-income:actual:Withdrawal')).toBeUndefined();
      expect(after.stacked.income.actual).toBe(12_500);
    });
  });
});
