import { emptyAppData } from '../actions';
import {
  applyBudgetPlanToMonth,
  budgetMonthView,
  budgetOverview,
  budgetItemDueDates,
  customizeMonthBudget,
  deleteItem,
  editItem,
  nextDueMonth,
  plannedForMonth,
} from '../budget';
import { createBackup, parseBackup, validateImportData } from '../backup';
import { pendingItems } from '../pending';
import { appDataSchema, SCHEMA_VERSION } from '../schemas';
import { budgetPlanFromLines } from '../../testFixtures/budget';

const today = '2026-01-01';

function customItem(
  firstDueMonth: string,
  dueDay: number,
  unit: 'days' | 'weeks' | 'months' | 'years',
  count: number,
  value = 100,
) {
  const plan = budgetPlanFromLines([{
    category: 'Recharge',
    value,
    dueDay,
    firstDueMonth,
  }], { incomes: [], repeatMonthly: true, repeatFrom: firstDueMonth });
  const item = plan.items[0];
  if (!item) throw new Error('Custom Budget item fixture is missing.');
  Object.assign(item, { frequency: 'custom', customInterval: { unit, count } });
  return { plan, item };
}

describe('P20-V-R1 configurable Budget item recurrence', () => {
  it.each([
    ['days', 28, '2026-01', ['2026-01-03', '2026-01-31']],
    ['weeks', 2, '2026-01', ['2026-01-03', '2026-01-17', '2026-01-31']],
    ['months', 1, '2026-02', ['2026-02-28']],
    ['years', 1, '2025-02', ['2025-02-28']],
  ] as const)('generates %s intervals from the original due-date anchor', (
    unit,
    count,
    month,
    expected,
  ) => {
    const firstDueMonth = unit === 'years' ? '2024-02' : unit === 'months' ? '2024-01' : '2026-01';
    const dueDay = unit === 'years' ? 29 : unit === 'months' ? 31 : 3;
    const { item } = customItem(firstDueMonth, dueDay, unit, count);
    expect(budgetItemDueDates(item, month)).toEqual(expected);
  });

  it('uses exact 28-day intervals across months and calculates monthly totals per occurrence', () => {
    const { item } = customItem('2026-01', 3, 'days', 28, 500);
    expect(budgetItemDueDates(item, '2026-02')).toEqual(['2026-02-28']);
    expect(budgetItemDueDates(item, '2026-03')).toEqual(['2026-03-28']);
    expect(plannedForMonth(item, '2026-01')).toBe(1_000);
    expect(plannedForMonth(item, '2026-02')).toBe(500);
    expect(plannedForMonth(item, '2025-12')).toBe(0);
    expect(budgetItemDueDates(item, '2025-12')).toEqual([]);
    expect(nextDueMonth(item, '2026-02')).toBe('2026-03');
    expect(nextDueMonth(item, '2025-12')).toBe('2026-01');
  });

  it('clamps month-end and leap-year occurrences from the original anchor without drift', () => {
    const monthly = customItem('2026-01', 31, 'months', 1).item;
    expect(budgetItemDueDates(monthly, '2026-02')).toEqual(['2026-02-28']);
    expect(budgetItemDueDates(monthly, '2026-03')).toEqual(['2026-03-31']);
    const leapYearly = customItem('2024-02', 29, 'years', 1).item;
    expect(budgetItemDueDates(leapYearly, '2025-02')).toEqual(['2025-02-28']);
    expect(budgetItemDueDates(leapYearly, '2028-02')).toEqual(['2028-02-29']);
  });

  it('calculates the next month for month-based recurrence and rejects malformed schedules', () => {
    const monthly = customItem('2026-01', 31, 'months', 2).item;
    expect(budgetItemDueDates(monthly, '2026-02')).toEqual([]);
    expect(nextDueMonth(monthly, '2026-02')).toBe('2026-03');
    expect(nextDueMonth(monthly, '2026-03')).toBe('2026-05');
    expect(nextDueMonth(monthly, '2025-10')).toBe('2026-01');
    expect(() => budgetItemDueDates({ ...monthly, dueDay: undefined }, '2026-02'))
      .toThrow('Choose an interval, first due month, and due day.');
    expect(() => budgetItemDueDates({
      ...monthly,
      customInterval: { unit: 'days', count: 0 },
    }, '2026-02')).toThrow('Choose a valid custom recurrence interval.');
  });

  it('sums month occurrences, applies snapshots, and allocates actuals in transaction-date order', () => {
    const { plan } = customItem('2026-01', 1, 'days', 14);
    const base = { ...emptyAppData(today), budgetPlan: plan };
    const snapshot = applyBudgetPlanToMonth(base, '2026-01', { newId: () => 'unused', today });
    const snapshotItem = snapshot.monthBudgets?.[0]?.items[0];
    expect(snapshotItem).toMatchObject({ frequency: 'custom', value: 100, snapshotPlanned: 300 });
    expect(budgetMonthView(snapshot, '2026-01', today).lines).toContainEqual(
      expect.objectContaining({ category: 'Recharge', planned: 300 }),
    );
    expect(budgetOverview(snapshot, '2026-01', today).sections)
      .toEqual(expect.arrayContaining([
        expect.objectContaining({
          items: expect.arrayContaining([expect.objectContaining({ title: 'Recharge', planned: 300 })]),
        }),
      ]));

    const withActuals = {
      ...snapshot,
      transactions: [
        { id: 'later', type: 'expense' as const, amount: 150, category: 'Recharge', note: '', date: '2026-01-20' },
        { id: 'earlier', type: 'expense' as const, amount: 50, category: 'Recharge', note: '', date: '2026-01-02' },
      ],
    };
    const pending = pendingItems(withActuals, '2026-01', today)
      .filter((row) => row.source.kind === 'budget');
    expect(pending.map(({ dueDate, amount, actionable }) => ({ dueDate, amount, actionable })))
      .toEqual([{ dueDate: '2026-01-29', amount: 100, actionable: true }]);
  });

  it('keeps recurring interval and frozen totals through month edits, following edits, and deletion scopes', () => {
    const { plan } = customItem('2026-01', 1, 'days', 14);
    const item = plan.items[0];
    if (!item) throw new Error('Custom Budget item fixture is missing.');
    item.id = 'recurring-charge';
    const base = applyBudgetPlanToMonth(
      { ...emptyAppData(today), budgetPlan: plan },
      '2026-01',
      { newId: () => 'unused', today },
    );

    const monthOnly = editItem(base, '2026-01', {
      itemId: item.id,
      patch: { value: 250 },
    }, 'month', today);
    expect(monthOnly.budgetPlan?.items[0]?.value).toBe(100);
    expect(monthOnly.monthBudgets?.[0]?.items[0]).toMatchObject({
      frequency: 'custom',
      value: 250,
      customInterval: { unit: 'days', count: 14 },
      snapshotPlanned: 750,
    });

    const following = editItem(monthOnly, '2026-01', {
      itemId: item.id,
      patch: { value: 200 },
    }, 'following', today);
    expect(following.budgetPlan?.items[0]).toMatchObject({
      value: 200,
      customInterval: { unit: 'days', count: 14 },
    });
    expect(following.monthBudgets?.[0]?.items[0]).toMatchObject({
      value: 200,
      customInterval: { unit: 'days', count: 14 },
      snapshotPlanned: 600,
    });

    const deletedMonth = deleteItem(following, '2026-01', {
      itemId: item.id,
    }, 'month', today);
    expect(deletedMonth.budgetPlan?.items).toHaveLength(1);
    expect(deletedMonth.monthBudgets?.[0]?.items).toHaveLength(0);
    const deletedFollowing = deleteItem(following, '2026-01', {
      itemId: item.id,
    }, 'following', today);
    expect(deletedFollowing.budgetPlan?.items).toHaveLength(0);
    expect(deletedFollowing.monthBudgets?.[0]?.items).toHaveLength(0);
  });

  it('preserves custom recurrence when a month snapshot is customized', () => {
    const { plan } = customItem('2026-01', 1, 'weeks', 2, 100);
    const base = applyBudgetPlanToMonth(
      { ...emptyAppData(today), budgetPlan: plan },
      '2026-01',
      { newId: () => 'unused', today },
    );
    const customized = customizeMonthBudget(base, '2026-01', {
      incomes: [],
      lines: [{ category: 'Recharge', planned: 250 }],
    }, today);
    expect(customized.monthBudgets?.[0]?.items[0]).toMatchObject({
      frequency: 'custom',
      value: 100,
      customInterval: { unit: 'weeks', count: 2 },
      snapshotPlanned: 250,
    });
    expect(budgetMonthView(customized, '2026-01', today).lines)
      .toContainEqual(expect.objectContaining({ category: 'Recharge', planned: 250 }));
  });

  it('rejects invalid custom schedules and does not allow them on Budget income', () => {
    const { plan, item } = customItem('2026-01', 1, 'days', 28);
    const missingInterval = {
      ...plan,
      items: [{ ...item, customInterval: undefined }],
    };
    expect(appDataSchema.safeParse({ ...emptyAppData(today), budgetPlan: missingInterval }).success)
      .toBe(false);
    const invalidInterval = {
      ...plan,
      items: [{ ...item, customInterval: { unit: 'days', count: 0 } }],
    };
    expect(appDataSchema.safeParse({ ...emptyAppData(today), budgetPlan: invalidInterval }).success)
      .toBe(false);
    const customIncome = {
      ...plan,
      incomes: [{
        id: 'income',
        name: 'Income',
        category: 'Salary',
        amount: 1000,
        frequency: 'custom',
        firstDueMonth: '2026-01',
      }],
      items: [],
    };
    expect(appDataSchema.safeParse({ ...emptyAppData(today), budgetPlan: customIncome }).success)
      .toBe(false);
  });

  it('validates, exports, imports, and persists the custom schedule in schema v25', async () => {
    const { plan } = customItem('2026-01', 31, 'months', 2);
    const data = applyBudgetPlanToMonth(
      { ...emptyAppData(today), budgetPlan: plan },
      '2026-01',
      { newId: () => 'unused', today },
    );
    expect(appDataSchema.safeParse(data).success).toBe(true);
    expect(SCHEMA_VERSION).toBe(25);
    const backup = await createBackup(data, {
      exportedAt: '2026-01-01T00:00:00.000Z',
      digest: async (value) => `test-${value.length}`,
    });
    expect(JSON.parse(backup)).toMatchObject({ schemaVersion: 25 });
    const imported = await parseBackup(backup, {
      today,
      newId: () => 'unused',
      digest: async (value) => `test-${value.length}`,
    });
    if (!imported.ok) throw new Error(`Custom Budget recurrence backup failed: ${imported.message}`);
    expect(imported.data.budgetPlan?.items[0]).toMatchObject({
      frequency: 'custom',
      customInterval: { unit: 'months', count: 2 },
      firstDueMonth: '2026-01',
      dueDay: 31,
    });
    expect(imported.data.monthBudgets?.[0]?.items[0]).toMatchObject({
      frequency: 'custom',
      customInterval: { unit: 'months', count: 2 },
      snapshotPlanned: 100,
    });
  });

  it('validates custom Budget recurrence in strict backup imports', () => {
    const { plan, item } = customItem('2026-01', 31, 'months', 2);
    const data = { ...emptyAppData(today), budgetPlan: plan };
    expect(validateImportData(data).ok).toBe(true);

    expect(validateImportData({
      ...data,
      budgetPlan: { ...plan, items: [{ ...item, dueDay: undefined }] },
    }).ok).toBe(false);
    expect(validateImportData({
      ...data,
      budgetPlan: { ...plan, items: [{ ...item, customInterval: undefined }] },
    }).ok).toBe(false);
    expect(validateImportData({
      ...data,
      budgetPlan: {
        ...plan,
        items: [{ ...item, customInterval: { unit: 'months', count: 0 } }],
      },
    }).ok).toBe(false);
    expect(validateImportData({
      ...data,
      budgetPlan: {
        ...plan,
        items: [{ ...item, frequency: 'monthly', customInterval: { unit: 'months', count: 2 } }],
      },
    }).ok).toBe(false);
  });
});
