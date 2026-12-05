import { emptyAppData } from '../actions';
import { applyBudgetPlanToMonth, budgetCarryForward, budgetOverview, deleteItem, editItem } from '../budget';
import { createBackup, parseBackup } from '../backup';
import { migratePersisted } from '../../data/migrate';
import { pendingItems } from '../pending';
import { SCHEMA_VERSION } from '../schemas';
import { budgetPlanFromLines } from '../../testFixtures/budget';

const today = '2026-01-01';

function carryData(
  frequency: 'monthly' | 'quarterly' | 'once' = 'monthly',
  carryForward = true,
) {
  const budgetPlan = budgetPlanFromLines([{
    category: 'Donation',
    value: 500,
    dueDay: 5,
    frequency,
    firstDueMonth: '2026-01',
  }], {
    incomes: [],
    repeatMonthly: true,
    repeatFrom: '2026-01',
  });
  const item = budgetPlan.items[0];
  if (!item) throw new Error('Budget item fixture is missing.');
  budgetPlan.items = [{ ...item, carryForward }];
  return { ...emptyAppData(today), budgetPlan };
}

function expense(id: string, month: string, amount: number) {
  return {
    id,
    type: 'expense' as const,
    amount,
    category: 'Donation',
    note: '',
    date: `${month}-10`,
  };
}

describe('Budget carry-forward', () => {
  it('adds only the prior positive remainder to the recurring base amount', () => {
    const data = {
      ...carryData(),
      transactions: [expense('jan-donation', '2026-01', 400)],
    };
    const itemId = data.budgetPlan?.items[0]?.id;
    if (!itemId) throw new Error('Budget item ID is missing.');

    expect(budgetCarryForward(data, itemId, '2026-02')).toEqual({
      base: 500,
      carriedForward: 100,
      available: 600,
      actual: 0,
      remaining: 600,
    });
    expect(data.budgetPlan?.items[0]?.value).toBe(500);
    expect(budgetOverview(data, '2026-02', today).sections)
      .toEqual(expect.arrayContaining([
        expect.objectContaining({
          items: expect.arrayContaining([
            expect.objectContaining({
              title: 'Donation',
              planned: 500,
              carriedForward: 100,
              available: 600,
            }),
          ]),
        }),
      ]));
  });

  it('chains only positive balances and floors a fully spent or overspent month at zero', () => {
    const data = {
      ...carryData(),
      transactions: [
        expense('jan-donation', '2026-01', 400),
        expense('feb-donation', '2026-02', 550),
        expense('mar-donation', '2026-03', 550),
      ],
    };
    const itemId = data.budgetPlan?.items[0]?.id;
    if (!itemId) throw new Error('Budget item ID is missing.');

    expect(budgetCarryForward(data, itemId, '2026-03')).toMatchObject({
      base: 500,
      carriedForward: 50,
      available: 550,
      actual: 550,
      remaining: 0,
    });
    expect(budgetCarryForward(data, itemId, '2026-04')).toMatchObject({
      base: 500,
      carriedForward: 0,
      available: 500,
      actual: 0,
      remaining: 500,
    });
  });

  it('carries through a non-due month, while expenses in that month reduce the balance', () => {
    const data = {
      ...carryData('quarterly'),
      transactions: [
        expense('jan-donation', '2026-01', 400),
        expense('feb-donation', '2026-02', 40),
      ],
    };
    const itemId = data.budgetPlan?.items[0]?.id;
    if (!itemId) throw new Error('Budget item ID is missing.');

    expect(budgetCarryForward(data, itemId, '2026-03')).toMatchObject({
      base: 0,
      carriedForward: 60,
      available: 60,
      actual: 0,
      remaining: 60,
    });
    expect(budgetCarryForward(data, itemId, '2026-04')).toMatchObject({
      base: 500,
      carriedForward: 60,
      available: 560,
    });
    expect(pendingItems(data, '2026-03', today)).toEqual(expect.arrayContaining([
      expect.objectContaining({
        title: 'Donation',
        amount: 60,
        carryForwardAmount: 60,
        status: 'planned',
        source: expect.objectContaining({ kind: 'budget', month: '2026-03' }),
      }),
    ]));
  });

  it('does not carry when disabled, once-only, or offset by an income refund', () => {
    const disabled = carryData('monthly', false);
    const once = carryData('once');
    const itemId = disabled.budgetPlan?.items[0]?.id;
    const onceItemId = once.budgetPlan?.items[0]?.id;
    if (!itemId || !onceItemId) throw new Error('Budget item IDs are missing.');
    disabled.transactions = [expense('jan-donation', '2026-01', 400)];
    once.transactions = [expense('jan-donation', '2026-01', 400)];
    const withRefund = {
      ...carryData(),
      transactions: [
        expense('jan-donation', '2026-01', 400),
        {
          id: 'refund',
          type: 'income' as const,
          amount: 100,
          category: 'Other',
          note: 'Refund',
          date: '2026-01-20',
        },
      ],
    };

    expect(budgetCarryForward(disabled, itemId, '2026-02').carriedForward).toBe(0);
    expect(budgetCarryForward(once, onceItemId, '2026-02').carriedForward).toBe(0);
    expect(budgetCarryForward(withRefund, itemId, '2026-02').carriedForward).toBe(100);
  });

  it('recomputes after an expense is corrected or deleted and exposes the remainder in Transactions', () => {
    const base = carryData();
    const itemId = base.budgetPlan?.items[0]?.id;
    if (!itemId) throw new Error('Budget item ID is missing.');
    const original = {
      ...base,
      transactions: [expense('jan-donation', '2026-01', 400)],
    };
    const edited = {
      ...original,
      transactions: [expense('jan-donation', '2026-01', 450)],
    };
    const deleted = { ...original, transactions: [] };
    const pending = pendingItems(original, '2026-02', today)
      .find((item) => item.source.kind === 'budget');

    expect(budgetCarryForward(edited, itemId, '2026-02').carriedForward).toBe(50);
    expect(budgetCarryForward(deleted, itemId, '2026-02').carriedForward).toBe(500);
    expect(pending).toMatchObject({
      amount: 600,
      carryForwardAmount: 100,
      source: { kind: 'budget', month: '2026-02' },
    });
  });

  it('respects month-only and following edits, while earlier snapshots keep their base', () => {
    const base = carryData();
    const item = base.budgetPlan?.items[0];
    if (!item) throw new Error('Budget item fixture is missing.');
    const january = applyBudgetPlanToMonth({
      ...base,
      transactions: [expense('jan-donation', '2026-01', 400)],
    }, '2026-01', { newId: () => 'unused', today });

    const monthOnly = editItem(january, '2026-01', {
      itemId: item.id,
      patch: { carryForward: false },
    }, 'month', today);
    expect(monthOnly.budgetPlan?.items[0]?.carryForward).toBe(true);
    expect(monthOnly.monthBudgets?.[0]?.items[0]?.carryForward).toBe(false);
    expect(budgetCarryForward(monthOnly, item.id, '2026-02').carriedForward).toBe(0);

    const following = editItem(january, '2026-01', {
      itemId: item.id,
      patch: { carryForward: false },
    }, 'following', today);
    expect(following.budgetPlan?.items[0]?.carryForward).toBe(false);
    expect(following.monthBudgets?.[0]?.items[0]?.carryForward).toBe(false);
    expect(budgetCarryForward(following, item.id, '2026-02').carriedForward).toBe(0);

    const revisedLater = editItem(january, '2026-02', {
      itemId: item.id,
      patch: { value: 800 },
    }, 'following', today);
    expect(revisedLater.monthBudgets?.find((month) => month.month === '2026-01')?.items[0]?.value)
      .toBe(500);
    expect(budgetCarryForward(revisedLater, item.id, '2026-02')).toMatchObject({
      base: 800,
      carriedForward: 100,
      available: 900,
    });

    const deletedFollowing = deleteItem(january, '2026-01', { itemId: item.id }, 'following', today);
    expect(budgetCarryForward(deletedFollowing, item.id, '2026-02')).toEqual({
      base: 0,
      carriedForward: 0,
      available: 0,
      actual: 0,
      remaining: 0,
    });
  });

  it('persists carry-forward in frozen snapshots and migrates older data as disabled', async () => {
    const base = carryData();
    const item = base.budgetPlan?.items[0];
    if (!item) throw new Error('Budget item fixture is missing.');
    const snapshotted = applyBudgetPlanToMonth(base, '2026-01', {
      newId: () => 'unused',
      today,
    });
    const legacy = migratePersisted({
      ...base,
      budgetPlan: { ...base.budgetPlan, items: [{ ...item, carryForward: undefined }] },
      monthBudgets: snapshotted.monthBudgets?.map((month) => ({
        ...month,
        items: month.items.map(({ carryForward: _carryForward, ...row }) => row),
      })),
    }, 25) as typeof base;

    expect(SCHEMA_VERSION).toBe(27);
    expect(legacy.budgetPlan?.items[0]?.carryForward).toBe(false);
    expect(legacy.monthBudgets?.[0]?.items[0]?.carryForward).toBe(false);

    const backup = await createBackup(snapshotted, {
      exportedAt: '2026-01-01T00:00:00.000Z',
      digest: async (value) => `test-${value.length}`,
    });
    expect(JSON.parse(backup)).toMatchObject({ schemaVersion: 27 });
    const imported = await parseBackup(backup, {
      today,
      newId: () => 'unused',
      digest: async (value) => `test-${value.length}`,
    });
    if (!imported.ok) throw new Error(`Carry-forward backup failed: ${imported.message}`);
    expect(imported.data.monthBudgets?.[0]?.items[0]?.carryForward).toBe(true);
  });
});
