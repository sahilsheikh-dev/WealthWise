import type { StateStorage } from 'zustand/middleware';

import { mockAppData } from '../../mock/data';
import { makeV1Fixture, makeV2Fixture, makeV4Fixture, makeV5Fixture, makeV6Fixture } from '../testFixtures/v1';
import { makeV10Fixture } from '../testFixtures/v10';
import { makeV11Fixture } from '../testFixtures/v11';
import { makeV12Fixture } from '../testFixtures/v12';
import { createSafeStorage } from '../safeStorage';
import { buildSanitizedRecoveryReport } from '../../domain/recoveryDiagnostics';
import { utf8ByteLength } from '../../lib/storageGuard';

class MemoryStorage implements StateStorage {
  values = new Map<string, string>();
  failWrites = false;
  setCalls: string[] = [];

  getItem(name: string): string | null {
    return this.values.get(name) ?? null;
  }

  setItem(name: string, value: string): void {
    this.setCalls.push(name);
    if (this.failWrites) throw new Error('disk full');
    this.values.set(name, value);
  }

  removeItem(name: string): void {
    this.values.delete(name);
  }
}

const blob = (data: unknown = mockAppData, version = 3) => JSON.stringify({ state: { data }, version });

function makeLegacyData(version: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19): unknown {
  if (version === 1) return makeV1Fixture();
  if (version === 4) return makeV4Fixture();
  if (version === 5) return makeV5Fixture();
  if (version === 6) return makeV6Fixture();
  if (version === 7) {
    const { budgetPlan: _budgetPlan, ...rest } = mockAppData;
    return {
      ...rest,
      budgetTemplates: [],
      defaultBudgetTemplateId: null,
      monthBudgets: [],
    };
  }
  if (version === 8) {
    const budgetPlan = mockAppData.budgetPlan
      ? {
        ...mockAppData.budgetPlan,
        plannedIncome: mockAppData.budgetPlan.incomes.reduce((total, income) => total + income.amount, 0),
        incomes: undefined,
      }
      : null;
    return {
      ...mockAppData,
      budgetPlan,
      monthBudgets: (mockAppData.monthBudgets ?? []).map((budget) => ({
        ...budget,
        plannedIncome: budget.incomes.reduce((total, income) => total + income.amount, 0),
        incomes: undefined,
      })),
    };
  }
  if (version === 9) {
    const { sections: _sections, items, ...plan } = mockAppData.budgetPlan ?? {
      incomes: [], repeatMonthly: false, repeatFrom: null, sections: [], items: [],
    };
    return {
      ...mockAppData,
      budgetPlan: {
        ...plan,
        lines: items.map((item) => ({
          category: item.name,
          mode: item.mode,
          value: item.value,
          ...(item.dueDay === undefined ? {} : { dueDay: item.dueDay }),
        })),
      },
      monthBudgets: (mockAppData.monthBudgets ?? []).map(({ sections: _snapshotSections, items: snapshotItems, ...budget }) => ({
        ...budget,
        lines: snapshotItems.map((item) => ({
          category: item.name,
          planned: item.value,
          ...(item.dueDay === undefined ? {} : { dueDay: item.dueDay }),
        })),
      })),
    };
  }
  if (version === 10) return makeV10Fixture();
  if (version === 11) return makeV11Fixture();
  if (version === 12) return makeV12Fixture();
  if (version === 13) return mockAppData;
  if (version === 14) {
    return {
      ...mockAppData,
      coverGoals: [
        { type: 'term-life', targetMode: 'income-multiple', targetValue: 10 },
        { type: 'health', targetMode: 'amount' },
        { type: 'motor', targetMode: 'active-only' },
        { type: 'home', targetMode: 'active-only' },
        { type: 'other', targetMode: 'active-only' },
      ],
    };
  }
  if (version === 15) return mockAppData;
  if (version === 16) {
    return {
      ...mockAppData,
      coverGoals: [],
      policies: mockAppData.policies.map((policy) => ({ ...policy, coverGoalId: 'legacy-cover' })),
    };
  }
  if (version === 17 || version === 18 || version === 19) return mockAppData;
  const v2 = makeV2Fixture();
  if (version === 2) return v2;
  return {
    ...v2,
    settings: { ...v2.settings, monthlySalary: null, onboarded: true },
  };
}

describe('createSafeStorage', () => {
  it('returns valid serialized data without creating a backup', async () => {
    const base = new MemoryStorage();
    const raw = blob();
    base.values.set('wealthwise.app.v1', raw);
    const onCorrupt = jest.fn();
    const safe = createSafeStorage(base, { onWriteError: jest.fn(), onCorrupt }, { blockWrites: () => false });
    await expect(safe.getItem('wealthwise.app.v1')).resolves.toBe(raw);
    expect(onCorrupt).not.toHaveBeenCalled();
    await expect(safe.getItem('absent')).resolves.toBeNull();
  });

  it.each([
    ['invalid-blob', JSON.stringify({ other: true }), 'corrupt'],
    ['invalid-json', '{not json', 'corrupt'],
    ['invalid-schema', blob({ transactions: [] }, 0), 'corrupt'],
    ['newer-version', blob(mockAppData, 29), 'newer-version'],
  ] as const)('backs up a %s blob and reports its reason', async (expectedReason, raw, callbackReason) => {
    const base = new MemoryStorage();
    base.values.set('wealthwise.app.v1', raw);
    const onCorrupt = jest.fn();
    const safe = createSafeStorage(base, { onWriteError: jest.fn(), onCorrupt }, { blockWrites: () => false });
    await expect(safe.getItem('wealthwise.app.v1')).resolves.toBeNull();
    const backup = [...base.values.entries()].find(([key]) => key.startsWith('wealthwise.app.v1.corrupt.'));
    if (expectedReason === 'newer-version') {
      expect(backup).toBeUndefined();
    } else {
      expect(backup?.[1]).toBe(raw);
    }
    expect(onCorrupt).toHaveBeenCalledWith(expect.objectContaining({
      name: 'wealthwise.app.v1',
      backupKey: backup?.[0] ?? 'wealthwise.app.v1.corrupt.latest',
      reason: expectedReason,
    }));
    expect(callbackReason).toBe(expectedReason === 'newer-version' ? 'newer-version' : 'corrupt');
  });

  it('keeps at most latest and previous corruption backups and avoids duplicate writes', async () => {
    const base = new MemoryStorage();
    const hooks = { onWriteError: jest.fn(), onCorrupt: jest.fn() };
    const safe = createSafeStorage(base, hooks, { blockWrites: () => false });
    const first = '{first corrupt blob';
    base.values.set('wealthwise.app.v1', first);

    await safe.getItem('wealthwise.app.v1');
    const writesAfterFirst = [...base.values.keys()].filter((key) => key.includes('.corrupt.'));
    await safe.getItem('wealthwise.app.v1');
    await safe.getItem('wealthwise.app.v1');
    expect([...base.values.keys()].filter((key) => key.includes('.corrupt.'))).toEqual(writesAfterFirst);
    expect(base.setCalls.filter((key) => key.includes('.corrupt.'))).toHaveLength(1);
    expect(base.values.get('wealthwise.app.v1.corrupt.latest')).toBe(first);

    const second = '{second corrupt blob';
    base.values.set('wealthwise.app.v1', second);
    await safe.getItem('wealthwise.app.v1');
    expect(base.values.get('wealthwise.app.v1.corrupt.latest')).toBe(second);
    expect(base.values.get('wealthwise.app.v1.corrupt.previous')).toBe(first);
    expect([...base.values.keys()].filter((key) => key.includes('.corrupt.'))).toHaveLength(2);
    expect(base.setCalls.filter((key) => key.includes('.corrupt.'))).toHaveLength(3);
  });

  it('reports storage write failures without throwing and blocks writes on request', async () => {
    const base = new MemoryStorage();
    base.failWrites = true;
    const onWriteError = jest.fn();
    const safe = createSafeStorage(base, { onWriteError, onCorrupt: jest.fn() }, { blockWrites: () => false });
    await expect(safe.setItem('key', 'value')).resolves.toBeUndefined();
    expect(onWriteError).toHaveBeenCalledWith('Your last change could not be saved. Free up storage and try again.');
    base.failWrites = false;
    const blocked = createSafeStorage(base, { onWriteError, onCorrupt: jest.fn() }, { blockWrites: () => true });
    await blocked.setItem('blocked', 'value');
    expect(base.values.has('blocked')).toBe(false);
  });

  it('reports UTF-8 bytes for a valid read and successful writes to the tracked key', async () => {
    const base = new MemoryStorage();
    const onWriteSuccess = jest.fn();
    const safe = createSafeStorage(
      base,
      { onWriteError: jest.fn(), onCorrupt: jest.fn() },
      { blockWrites: () => false, trackedKey: 'app', onReadSuccess: onWriteSuccess, onWriteSuccess },
    );
    await safe.setItem('other', '₹');
    expect(onWriteSuccess).not.toHaveBeenCalled();
    await safe.setItem('app', '₹🙂');
    expect(onWriteSuccess).toHaveBeenCalledWith(7);
    onWriteSuccess.mockClear();
    const validValue = blob(mockAppData, 4);
    base.values.set('app', validValue);
    await safe.getItem('app');
    expect(onWriteSuccess).toHaveBeenCalledWith(utf8ByteLength(validValue));
    onWriteSuccess.mockClear();
    base.failWrites = true;
    await safe.setItem('app', 'failed');
    expect(onWriteSuccess).not.toHaveBeenCalled();
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] as const)('copies the raw v%s payload exactly once and never overwrites its archive', async (version) => {
    const name = 'wealthwise.app.v1';
    const base = new MemoryStorage();
    const raw = blob(makeLegacyData(version), version);
    const migrated = JSON.stringify({ state: { data: mockAppData }, version: 20 });
    const premigrationKey = `${name}.premigration.v${version}`;
    base.values.set(name, raw);
    const safe = createSafeStorage(
      base,
      { onWriteError: jest.fn(), onCorrupt: jest.fn() },
      { blockWrites: () => false },
    );
    await safe.getItem(name);
    await safe.setItem(name, migrated);
    expect(base.values.get(premigrationKey)).toBe(raw);
    expect(base.setCalls.filter((key) => key === premigrationKey)).toHaveLength(1);

    const nextLaunch = createSafeStorage(
      base,
      { onWriteError: jest.fn(), onCorrupt: jest.fn() },
      { blockWrites: () => false },
    );
    await nextLaunch.getItem(name);
    await nextLaunch.setItem(name, migrated);
    expect(base.setCalls.filter((key) => key === premigrationKey)).toHaveLength(1);
    expect(base.values.get(premigrationKey)).toBe(raw);

    const existingArchive = 'previously archived bytes';
    const alreadyArchived = new MemoryStorage();
    alreadyArchived.values.set(name, raw);
    alreadyArchived.values.set(premigrationKey, existingArchive);
    const safeWithArchive = createSafeStorage(
      alreadyArchived,
      { onWriteError: jest.fn(), onCorrupt: jest.fn() },
      { blockWrites: () => false },
    );
    await safeWithArchive.getItem(name);
    await safeWithArchive.setItem(name, migrated);
    expect(alreadyArchived.values.get(premigrationKey)).toBe(existingArchive);
    expect(alreadyArchived.setCalls.filter((key) => key === premigrationKey)).toHaveLength(0);
  });

  it('allows v24-v27 pre-migration persisted data (including legacy balance holdings) to pass through to migration and archives once (P30-B-R1)', async () => {
    const base = new MemoryStorage();
    const legacyV27 = blob({
      ...mockAppData,
      holdings: [
        {
          id: 'h-bal',
          kind: 'manual',
          name: 'Legacy Cash',
          type: 'Cash',
          invested: 5_000,
          value: 5_000,
          valueAsOf: '2026-10-01',
          valuationMethod: 'balance',
          logs: [],
        },
        {
          id: 'h-bal-int',
          kind: 'manual',
          name: 'Legacy Savings',
          type: 'Savings account',
          invested: 20_000,
          value: 20_500,
          valueAsOf: '2026-10-01',
          valuationMethod: 'balanceInterest',
          logs: [],
        },
      ],
    }, 27);
    base.values.set('wealthwise.app.v1', legacyV27);
    const onCorrupt = jest.fn();
    const safe = createSafeStorage(base, { onWriteError: jest.fn(), onCorrupt }, { blockWrites: () => false });

    await expect(safe.getItem('wealthwise.app.v1')).resolves.toBe(legacyV27);
    expect(onCorrupt).not.toHaveBeenCalled();

    await safe.setItem('wealthwise.app.v1', blob(mockAppData, 28));
    expect(base.values.get('wealthwise.app.v1.premigration.v27')).toBe(legacyV27);
  });

  it('builds a sanitized recovery diagnostic report without exposing personal financial data (P30-B-R1)', () => {
    const secretRaw = JSON.stringify({
      version: 28,
      state: {
        data: {
          ...mockAppData,
          settings: { ...mockAppData.settings, name: 'Private Owner Name', monthlySalary: 123456 },
          transactions: [
            { id: 'tx-secret', type: 'expense', amount: 98765, category: 'Food', note: 'Secret Merchant Note', date: '2026-10-10' },
          ],
          holdings: [
            { id: 'h-secret', kind: 'manual', name: 'Secret Holding', type: 'Cash', invested: 55555, value: 66666, valuationMethod: 'balance', logs: [] },
          ],
        },
      },
    });
    const report = buildSanitizedRecoveryReport(secretRaw, '2027-01-01');
    const parsed = JSON.parse(report) as Record<string, unknown>;
    expect(parsed).toMatchObject({
      app: 'wealthwise',
      generatedAt: '2027-01-01',
      persistedVersion: 28,
      status: 'invalid-schema',
      holdingValuationMethods: ['balance'],
      containsFinancialData: false,
    });
    expect(report).not.toContain('Private Owner Name');
    expect(report).not.toContain('123456');
    expect(report).not.toContain('Secret Merchant Note');
    expect(report).not.toContain('98765');
    expect(report).not.toContain('Secret Holding');
    expect(report).not.toContain('55555');

    const invalidJson = JSON.parse(buildSanitizedRecoveryReport('{not json', '2027-01-01')) as Record<string, unknown>;
    expect(invalidJson).toMatchObject({ status: 'invalid-json', containsFinancialData: false });

    const arrayBlob = JSON.parse(buildSanitizedRecoveryReport('[1, 2, 3]', '2027-01-01')) as Record<string, unknown>;
    expect(arrayBlob).toMatchObject({ status: 'invalid-blob', valueType: 'array', containsFinancialData: false });

    const missingData = JSON.parse(buildSanitizedRecoveryReport(JSON.stringify({ version: 28, state: {} }), '2027-01-01')) as Record<string, unknown>;
    expect(missingData).toMatchObject({ status: 'missing-data', persistedVersion: 28, containsFinancialData: false });

    const validSchema = JSON.parse(buildSanitizedRecoveryReport(blob(mockAppData, 28), '2027-01-01')) as Record<string, unknown>;
    expect(validSchema).toMatchObject({ status: 'valid-schema', persistedVersion: 28, schemaIssues: [], containsFinancialData: false });
  });
});
