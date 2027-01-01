import { emptyAppData, NotFoundError } from '../actions';
import {
  addLiabilityWithHistory,
  addPlanWithHistory,
  addPolicyWithHistory,
  clearDue,
  clearDuesThrough,
  clearPastDues,
  duesThroughPreview,
  NothingToClearError,
  pendingDues,
  TooManyDuesError,
  undoClearDue,
  undoClearDuesThrough,
} from '../dues';
import { loanState, amortizedBalanceAfter } from '../liability';
import { validateIntegrity } from '../links';
import { liabilitySchedule, planSchedule, upcomingDue } from '../schedule';
import { policySchedule } from '../policySchedule';
import type { ManualHolding, OneTimeLiability, PlanHolding, Policy, RecurringLiability } from '../types';

const base = () => emptyAppData('2026-01-01');

const plan = (changes: Partial<PlanHolding> = {}): PlanHolding => ({
  id: 'plan',
  kind: 'plan',
  name: 'Monthly plan',
  type: 'Mutual fund / SIP',
  frequency: 'monthly',
  amount: 100,
  ratePct: 0,
  stepUpPct: 0,
  tenureYears: 1,
  startDate: '2026-01-01',
  trackFrom: '2026-01-01',
  opening: 0,
  actualValue: null,
  actualValueDate: null,
  logs: [],
  ...changes,
});

const manual = (changes: Partial<ManualHolding> = {}): ManualHolding => ({
  id: 'fixed-deposit',
  kind: 'manual',
  name: 'Fixed deposit',
  type: 'Fixed deposit',
  invested: 1_000,
  value: 1_250,
  valueAsOf: '2026-01-01',
  maturityDate: '2026-02-15',
  logs: [],
  ...changes,
});

const liability = (changes: Partial<RecurringLiability> = {}): RecurringLiability => ({
  id: 'liability',
  kind: 'recurring',
  name: 'Monthly liability',
  type: 'Personal loan',
  principal: 1_200,
  ratePct: 0,
  startDate: '2026-01-01',
  tenureMonths: 12,
  emi: 100,
  payments: [],
  settlement: null,
  ...changes,
});

const oneTimeLiability = (changes: Partial<OneTimeLiability> = {}): OneTimeLiability => ({
  id: 'one-time',
  kind: 'one-time',
  name: 'Friend',
  type: 'Borrowed money',
  principal: 1_000,
  ratePct: 0,
  startDate: '2026-01-01',
  dueDate: '2026-01-01',
  payments: [],
  ...changes,
});

const policy = (changes: Partial<Policy> = {}): Policy => ({
  id: 'policy',
  name: 'Health cover',
  insurer: 'Insurer',
  kind: 'health',
  premium: 50,
  frequency: 'monthly',
  startDate: '2026-01-01',
  status: 'active',
  premiumYears: 1,
  trackFrom: '2026-01-01',
  currentValue: null,
  valueAsOf: null,
  payments: [],
  ...changes,
});

function withPlan(item = plan()) {
  return { ...base(), holdings: [item] };
}

function withLiability(item = liability()) {
  return { ...base(), liabilities: [item] };
}

function withPolicy(item = policy()) {
  return { ...base(), policies: [item] };
}

describe('schedule slot compatibility', () => {
  it('keeps the pre-refactor plan and recurring-liability outputs across a fixed date grid', () => {
    const planGrid = ['2026-01-30', '2026-01-31', '2026-03-01', '2027-01-31'].map((asOf) => {
      const schedule = planSchedule(plan({
        startDate: '2026-01-31',
        trackFrom: '2026-01-31',
      }), asOf);
      return {
        first: schedule.rows.slice(0, 3).map(({ dueDate, amount, status }) => [dueDate, amount, status]),
        summary: [schedule.summary.paid, schedule.summary.ongoing, schedule.summary.overdue, schedule.summary.upcoming],
      };
    });
    expect(planGrid).toEqual([
      {
        first: [['2026-01-31', 100, 'upcoming'], ['2026-02-28', 100, 'upcoming'], ['2026-03-31', 100, 'upcoming']],
        summary: [0, 0, 0, 12],
      },
      {
        first: [['2026-01-31', 100, 'ongoing'], ['2026-02-28', 100, 'upcoming'], ['2026-03-31', 100, 'upcoming']],
        summary: [0, 1, 0, 11],
      },
      {
        first: [['2026-01-31', 100, 'overdue'], ['2026-02-28', 100, 'ongoing'], ['2026-03-31', 100, 'upcoming']],
        summary: [0, 1, 1, 10],
      },
      {
        first: [['2026-01-31', 100, 'overdue'], ['2026-02-28', 100, 'overdue'], ['2026-03-31', 100, 'overdue']],
        summary: [0, 0, 12, 0],
      },
    ]);

    const liabilityGrid = ['2026-01-31', '2026-02-28', '2026-04-30'].map((asOf) => {
      const schedule = liabilitySchedule(liability({
        principal: 300,
        tenureMonths: 3,
        emi: 100,
        startDate: '2026-01-31',
      }), asOf);
      return {
        rows: schedule.rows.map(({ dueDate, amount, status, balanceAfter }) => [dueDate, amount, status, balanceAfter]),
        shortfall: schedule.shortfall,
      };
    });
    expect(liabilityGrid).toEqual([
      {
        rows: [
          ['2026-02-28', 100, 'upcoming', 200],
          ['2026-03-31', 100, 'upcoming', 100],
          ['2026-04-30', 100, 'upcoming', 0],
        ],
        shortfall: false,
      },
      {
        rows: [
          ['2026-02-28', 100, 'ongoing', 200],
          ['2026-03-31', 100, 'upcoming', 100],
          ['2026-04-30', 100, 'upcoming', 0],
        ],
        shortfall: false,
      },
      {
        rows: [
          ['2026-02-28', 100, 'overdue', 200],
          ['2026-03-31', 100, 'overdue', 100],
          ['2026-04-30', 100, 'ongoing', 0],
        ],
        shortfall: false,
      },
    ]);
  });
});

describe('pending dues', () => {
  it.each([
    { label: 'plan', item: plan(), count: 2, amount: 200, firstAmount: 100 },
    { label: 'recurring liability', item: liability(), count: 1, amount: 100, firstAmount: 100 },
    { label: 'policy', item: policy(), count: 2, amount: 100, firstAmount: 50 },
  ])('includes due-today slots and excludes upcoming slots for a $label', ({ label, item, count, amount, firstAmount }) => {
    const result = pendingDues(item, '2026-02-01');
    expect(result.count).toBe(count);
    expect(result.amount).toBe(amount);
    expect(result.months).toEqual([
      ...(label === 'recurring liability' ? [] : [{ month: '2026-01', amount: firstAmount }]),
      { month: '2026-02', amount: label === 'policy' ? 50 : 100 },
    ]);
  });

  it('includes policy dues in Home upcoming dues when there are no liabilities', () => {
    const dues = upcomingDue(withPolicy(), '2026-01-01');
    expect(dues).toHaveLength(1);
    expect(dues[0]).toMatchObject({ kind: 'policy', parentId: 'policy', name: 'Health cover' });
  });

  it('generates a yearly policy schedule from the selected next due date', () => {
    const schedule = policySchedule(policy({
      frequency: 'yearly',
      endDate: '2026-12-31',
      startDate: '2026-01-01',
      trackFrom: '2026-01-31',
    }), '2026-02-01');
    expect(schedule.rows).toHaveLength(1);
    expect(schedule.rows[0]).toMatchObject({ dueDate: '2026-01-31', amount: 50, status: 'ongoing' });
  });

  it.each([
    ['monthly', 12, ['2024-01-31', '2024-02-29', '2024-03-31']],
    ['quarterly', 4, ['2024-01-31', '2024-04-30', '2024-07-31']],
    ['half-yearly', 2, ['2024-01-31', '2024-07-31']],
    ['yearly', 1, ['2024-01-31']],
    ['custom', 6, ['2024-01-31', '2024-03-31', '2024-05-31', '2024-07-31', '2024-09-30', '2024-11-30']],
  ] as const)('schedules each %s frequency with calendar month-end clamping', (frequency, count, dates) => {
    const schedule = policySchedule(policy({
      frequency,
      customIntervalMonths: frequency === 'custom' ? 2 : undefined,
      endDate: '2024-12-31',
      startDate: '2024-01-31',
      trackFrom: '2024-01-31',
    }), '2024-01-31');
    expect(schedule.rows).toHaveLength(count);
    expect(schedule.rows.slice(0, dates.length).map((row) => row.dueDate)).toEqual(dates);
  });

  it('stops policy dues after endDate and suppresses dues for inactive policies', () => {
    const active = policySchedule(policy({
      frequency: 'yearly',
      premiumYears: 5,
      startDate: '2026-01-31',
      trackFrom: '2026-01-31',
      endDate: '2028-01-30',
    }), '2026-01-01');
    expect(active.rows.map((row) => row.dueDate)).toEqual(['2026-01-31', '2027-01-31']);
    const inactive = policy({ status: 'lapsed' });
    expect(policySchedule(inactive, '2026-01-01').rows).toEqual([]);
    expect(pendingDues(inactive, '2026-03-01')).toMatchObject({ count: 0, amount: 0, rows: [] });
  });

  it('starts policy tracking at the selected date and FIFO-matches existing payments', () => {
    const schedule = policySchedule(policy({
      frequency: 'quarterly',
      startDate: '2026-01-31',
      trackFrom: '2026-07-31',
      endDate: '2028-07-30',
      payments: [{ id: 'premium', date: '2026-08-01', amount: 50, note: '' }],
    }), '2026-09-01');
    expect(schedule.rows.map(({ dueDate, status, entryId }) => [dueDate, status, entryId]))
      .toEqual([
        ['2026-07-31', 'paid', 'premium'],
        ['2026-10-31', 'upcoming', undefined],
        ['2027-01-31', 'upcoming', undefined],
        ['2027-04-30', 'upcoming', undefined],
        ['2027-07-31', 'upcoming', undefined],
        ['2027-10-31', 'upcoming', undefined],
        ['2028-01-31', 'upcoming', undefined],
        ['2028-04-30', 'upcoming', undefined],
      ]);
  });

  it('matches dated payments to only their exact slot regardless of payment timing', () => {
    const dated = policy({
      frequency: 'monthly',
      trackFrom: '2026-11-07',
      endDate: '2027-01-31',
      payments: [
        { id: 'early', date: '2026-11-04', amount: 40, note: '', dueDate: '2026-11-07' },
        { id: 'late', date: '2026-12-20', amount: 60, note: '', dueDate: '2026-12-07' },
        { id: 'edited-slot', date: '2026-11-01', amount: 50, note: '', dueDate: '2026-10-07' },
      ],
    });

    expect(policySchedule(dated, '2026-11-04').rows.map(({ dueDate, status, entryId }) =>
      [dueDate, status, entryId],
    )).toEqual([
      ['2026-11-07', 'paid', 'early'],
      ['2026-12-07', 'upcoming', undefined],
      ['2027-01-07', 'upcoming', undefined],
    ]);
    expect(policySchedule(dated, '2026-12-20').rows.map(({ dueDate, status, entryId }) =>
      [dueDate, status, entryId],
    )).toEqual([
      ['2026-11-07', 'paid', 'early'],
      ['2026-12-07', 'paid', 'late'],
      ['2027-01-07', 'upcoming', undefined],
    ]);
  });

  it('does not let duplicate or future-dated explicit payments settle another slot', () => {
    const dated = policy({
      frequency: 'monthly',
      trackFrom: '2026-11-07',
      endDate: '2027-01-31',
      payments: [
        { id: 'later-duplicate', date: '2026-11-05', amount: 50, note: '', dueDate: '2026-11-07' },
        { id: 'first-duplicate', date: '2026-11-04', amount: 50, note: '', dueDate: '2026-11-07' },
        { id: 'future-payment', date: '2026-12-01', amount: 50, note: '', dueDate: '2026-12-07' },
        { id: 'legacy-payment', date: '2026-11-08', amount: 50, note: '' },
      ],
    });

    expect(policySchedule(dated, '2026-11-04').rows.map(({ dueDate, status, entryId }) =>
      [dueDate, status, entryId],
    )).toEqual([
      ['2026-11-07', 'paid', 'first-duplicate'],
      ['2026-12-07', 'upcoming', undefined],
      ['2027-01-07', 'upcoming', undefined],
    ]);
    expect(policySchedule(dated, '2026-12-01').rows.map(({ dueDate, status, entryId }) =>
      [dueDate, status, entryId],
    )).toEqual([
      ['2026-11-07', 'paid', 'first-duplicate'],
      ['2026-12-07', 'paid', 'future-payment'],
      ['2027-01-07', 'paid', 'legacy-payment'],
    ]);
  });

  it('starts at the selected next due date and advances after the first premium is paid', () => {
    const scheduled = policy({
      frequency: 'monthly',
      startDate: '2026-01-01',
      trackFrom: '2026-02-08',
      endDate: '2026-04-30',
    });
    expect(policySchedule(scheduled, '2026-02-01').rows.map((row) => row.dueDate))
      .toEqual(['2026-02-08', '2026-03-08', '2026-04-08']);
    const payment = clearDue(withPolicy(scheduled), { kind: 'policy', id: scheduled.id }, {
      date: '2026-02-08',
      newId: () => 'first-premium',
    });
    const paidPolicy = payment.data.policies[0];
    if (!paidPolicy) throw new Error('Paid policy was removed from the schedule.');
    expect(policySchedule(paidPolicy, '2026-02-08').summary.nextDue?.dueDate)
      .toBe('2026-03-08');
    expect(payment.data.transactions).toEqual([
      expect.objectContaining({
        type: 'expense',
        category: 'Health premium',
        source: { kind: 'policy-payment', parentId: scheduled.id, entryId: 'first-premium' },
      }),
    ]);
  });
});

describe('one-tap dues and undo', () => {
  it('records and undoes a maturity receipt once with its linked income transaction', () => {
    const data = { ...base(), holdings: [manual()] };
    const target = { kind: 'maturity' as const, id: 'fixed-deposit' };
    const cleared = clearDue(data, target, {
      date: '2026-02-15',
      newId: (() => {
        let next = 0;
        return () => `maturity-${++next}`;
      })(),
      rowId: 'maturity:fixed-deposit',
    });

    expect(cleared.data.holdings[0]).toMatchObject({
      logs: [expect.objectContaining({ kind: 'Withdrawal', date: '2026-02-15', amount: 1_250 })],
    });
    expect(cleared.data.transactions).toContainEqual(expect.objectContaining({
      type: 'income',
      amount: 1_250,
      category: 'Withdrawal',
      source: { kind: 'holding-entry', parentId: 'fixed-deposit', entryId: cleared.entryId },
    }));
    expect(() => clearDue(cleared.data, target, {
      date: '2026-02-16',
      newId: () => 'duplicate',
      rowId: 'maturity:fixed-deposit',
    })).toThrow(NothingToClearError);
    expect(undoClearDue(cleared.data, target, cleared.entryId)).toEqual(data);
  });

  it('rejects missing and non-manual holding targets', () => {
    const options = {
      date: '2026-01-10',
      newId: () => 'manual-payment',
      actualAmount: 250,
    };

    expect(() => clearDue(base(), { kind: 'holding', id: 'missing' }, options))
      .toThrow(NotFoundError);
    expect(() => clearDue(withPlan(), { kind: 'holding', id: 'plan' }, options))
      .toThrow(NotFoundError);
  });

  it('rejects missing, nonpositive and unsupported manual deposit amounts', () => {
    const data = {
      ...base(),
      holdings: [{
        id: 'manual-savings',
        kind: 'manual' as const,
        name: 'Savings reserve',
        type: 'Savings account' as const,
        invested: 1_000,
        value: 1_000,
        valueAsOf: '2026-01-01',
        logs: [],
      }],
    };
    const target = { kind: 'holding' as const, id: 'manual-savings' };
    const options = {
      date: '2026-01-10',
      newId: () => 'manual-payment',
    };

    expect(() => clearDue(data, target, options)).toThrow(RangeError);
    expect(() => clearDue(data, target, { ...options, actualAmount: 0 })).toThrow(RangeError);
    expect(() => clearDue(data, target, {
      ...options,
      actualAmount: 100_000_000_001,
    })).toThrow(RangeError);
  });

  it('defaults the note for a manual holding deposit', () => {
    const data = {
      ...base(),
      holdings: [{
        id: 'manual-savings',
        kind: 'manual' as const,
        name: 'Savings reserve',
        type: 'Savings account' as const,
        invested: 1_000,
        value: 1_000,
        valueAsOf: '2026-01-01',
        logs: [],
      }],
    };
    let id = 0;
    const result = clearDue(data, { kind: 'holding', id: 'manual-savings' }, {
      date: '2026-01-10',
      newId: () => `manual-payment-${++id}`,
      actualAmount: 250,
    });

    expect(result.data.holdings[0]).toMatchObject({
      kind: 'manual',
      logs: [{ kind: 'Deposit', note: '' }],
    });
  });

  it('clears and exactly undoes a manual holding deposit with its linked transaction', () => {
    const original = {
      ...base(),
      holdings: [{
        id: 'manual-savings',
        kind: 'manual' as const,
        name: 'Savings reserve',
        type: 'Savings account' as const,
        invested: 1_000,
        value: 1_100,
        valueAsOf: '2026-01-15',
        logs: [],
      }],
    };
    const target = { kind: 'holding' as const, id: 'manual-savings' };
    let id = 0;
    const cleared = clearDue(original, target, {
      date: '2026-01-10',
      newId: () => `manual-payment-${++id}`,
      actualAmount: 250,
      note: 'Monthly savings',
    });

    expect(cleared.data.holdings[0]).toMatchObject({
      kind: 'manual',
      value: 1_350,
      logs: [{
        id: 'manual-payment-1',
        date: '2026-01-10',
        amount: 250,
        kind: 'Deposit',
        note: 'Monthly savings',
        snapshotAdjustment: 250,
      }],
    });
    expect(cleared.data.transactions).toEqual([expect.objectContaining({
      id: 'manual-payment-2',
      type: 'invest',
      amount: 250,
      source: {
        kind: 'holding-entry',
        parentId: 'manual-savings',
        entryId: 'manual-payment-1',
      },
    })]);
    expect(validateIntegrity(cleared.data)).toEqual([]);
    expect(undoClearDue(cleared.data, target, cleared.entryId)).toEqual(original);
  });

  it('does not allow a fixed deposit to use manual holding clearDue', () => {
    const data = {
      ...base(),
      holdings: [{
        id: 'fixed',
        kind: 'manual' as const,
        name: 'Fixed deposit',
        type: 'Fixed deposit' as const,
        invested: 1_000,
        value: 1_000,
        valueAsOf: '2026-01-01',
        logs: [],
      }],
    };

    expect(() => clearDue(data, { kind: 'holding', id: 'fixed' }, {
      date: '2026-01-10',
      newId: () => 'fixed-entry',
      actualAmount: 100,
    })).toThrow('does not allow deposits or investment entries');
  });

  it('clears a one-time liability due with a linked Payment transaction', () => {
    const result = clearDue({ ...base(), liabilities: [oneTimeLiability()] }, {
      kind: 'liability', id: 'one-time',
    }, {
      date: '2026-01-01',
      newId: (() => { let id = 0; return () => `new-${++id}`; })(),
    });

    const updated = result.data.liabilities[0];
    expect(updated?.kind).toBe('one-time');
    if (updated?.kind !== 'one-time') throw new Error('Expected one-time liability.');
    expect(updated.payments[0]).toMatchObject({ amount: 1_000, kind: 'Payment', date: '2026-01-01' });
    expect(result.data.transactions).toHaveLength(1);
    const paidLiability = result.data.liabilities[0];
    if (!paidLiability || paidLiability.kind !== 'one-time') throw new Error('Expected one-time liability.');
    expect(loanState(paidLiability, '2026-01-01').balance).toBe(0);
    expect(liabilitySchedule(paidLiability, '2026-01-01').rows[0]?.status).toBe('paid');
    expect(validateIntegrity(result.data)).toEqual([]);
  });

  it('skips a one-time liability without a due date when clearing pending dues', () => {
    const data = { ...base(), liabilities: [oneTimeLiability({ dueDate: null })] };
    expect(() => clearDue(data, { kind: 'liability', id: 'one-time' }, {
      date: '2026-01-01', newId: () => 'unused',
    })).toThrow(NothingToClearError);
    expect(data.liabilities[0]).toMatchObject({ kind: 'one-time', dueDate: null, payments: [] });
  });

  it('clears a plan due with FIFO matching and undo restores the original data', () => {
    const original = withPlan(plan({
      logs: [{ id: 'deposit-existing', date: '2026-01-31', amount: 100, note: '', kind: 'Deposit' }],
    }));
    const withPending = withPlan();
    const cleared = clearDue(withPending, { kind: 'plan', id: 'plan' }, {
      date: '2026-02-01',
      newId: (() => { let id = 0; return () => `new-${++id}`; })(),
    });
    expect(cleared.entryId).toBe('new-1');
    expect(cleared.data.holdings[0]?.logs[0]).toMatchObject({ id: 'new-1', date: '2026-02-01', amount: 100, kind: 'Deposit' });
    expect(cleared.data.transactions[0]).toMatchObject({
      type: 'invest',
      date: '2026-02-01',
      amount: 100,
      source: { kind: 'holding-entry', parentId: 'plan', entryId: 'new-1' },
    });
    expect(validateIntegrity(cleared.data)).toEqual([]);
    expect(undoClearDue(cleared.data, { kind: 'plan', id: 'plan' }, cleared.entryId)).toEqual(withPending);
    expect(original).not.toEqual(withPending);
  });

  it('clears only the oldest selected future slot and rejects later slots', () => {
    const withFirstPaid = withPlan(plan({
      trackFrom: '2026-02-01',
      logs: [{ id: 'feb-deposit', date: '2026-02-01', amount: 100, note: '', kind: 'Deposit' }],
    }));
    expect(() => clearDue(withFirstPaid, { kind: 'plan', id: 'plan' }, {
      date: '2026-02-01',
      rowId: 'plan:3',
      newId: () => 'unused',
    })).toThrow(NothingToClearError);

    const cleared = clearDue(withFirstPaid, { kind: 'plan', id: 'plan' }, {
      date: '2026-02-01',
      rowId: 'plan:2',
      newId: (() => { let id = 0; return () => `future-${++id}`; })(),
    });
    expect(cleared.data.holdings[0]?.logs).toHaveLength(2);
    expect(cleared.data.transactions[0]).toMatchObject({
      date: '2026-02-01',
      amount: 100,
      source: { kind: 'holding-entry', parentId: 'plan', entryId: cleared.entryId },
    });
    expect(validateIntegrity(cleared.data)).toEqual([]);
  });

  it('clears recurring liability and policy dues with their source transaction', () => {
    const liabilityResult = clearDue(withLiability(), { kind: 'liability', id: 'liability' }, {
      date: '2026-02-01', newId: (() => { let id = 0; return () => `liability-${++id}`; })(),
    });
    expect(liabilityResult.data.transactions[0]).toMatchObject({
      type: 'expense',
      category: 'EMI',
      amount: 100,
      source: { kind: 'liability-payment', parentId: 'liability', entryId: 'liability-1' },
    });
    expect(validateIntegrity(liabilityResult.data)).toEqual([]);
    expect(undoClearDue(liabilityResult.data, { kind: 'liability', id: 'liability' }, liabilityResult.entryId))
      .toEqual(withLiability());

    const policyData = withPolicy();
    const otherPolicy = policy({ id: 'other-policy', name: 'Other policy' });
    const policyResult = clearDue({
      ...policyData,
      policies: [...policyData.policies, otherPolicy],
      transactions: [{
        id: 'unrelated',
        type: 'income',
        amount: 1,
        category: 'Salary',
        note: '',
        date: '2026-01-01',
      }],
    }, { kind: 'policy', id: 'policy' }, {
      date: '2026-02-01', newId: (() => { let id = 0; return () => `policy-${++id}`; })(),
    });
    expect(policyResult.data.transactions.find((transaction) => transaction.source?.kind === 'policy-payment')).toMatchObject({
      type: 'expense',
      category: 'Health premium',
      note: 'Health cover premium',
      amount: 50,
      source: { kind: 'policy-payment', parentId: 'policy', entryId: 'policy-1' },
    });
    expect(validateIntegrity(policyResult.data)).toEqual([]);
    const undone = undoClearDue(policyResult.data, { kind: 'policy', id: 'policy' }, policyResult.entryId);
    expect(undone.policies[1]).toEqual(otherPolicy);
    expect(undone.transactions).toEqual([{
      id: 'unrelated',
      type: 'income',
      amount: 1,
      category: 'Salary',
      note: '',
      date: '2026-01-01',
    }]);
  });

  it('uses the policy kind for typed premiums and the generic category for savings premiums', () => {
    let id = 0;
    const typedPayment = clearDue(withPolicy(), { kind: 'policy', id: 'policy' }, {
      date: '2026-02-01',
      newId: () => `custom-${++id}`,
    });
    expect(typedPayment.data.transactions[0]).toMatchObject({
      category: 'Health premium',
      source: { kind: 'policy-payment', parentId: 'policy' },
    });
    expect(validateIntegrity(typedPayment.data)).toEqual([]);
    const savings = policy({
      id: 'savings-policy',
      kind: 'life-savings',
      currentValue: 1_000,
      valueAsOf: '2026-01-01',
    });
    const savingsPayment = clearDue({
      ...base(),
      policies: [savings],
    }, { kind: 'policy', id: savings.id }, {
      date: '2026-02-01',
      newId: () => `custom-${++id}`,
    });
    expect(savingsPayment.data.transactions[0]?.category).toBe('Insurance premium');
    expect(validateIntegrity(savingsPayment.data)).toEqual([]);
  });

  it('throws NothingToClearError without changing the input reference', () => {
    const data = withPlan(plan({ startDate: '2026-01-01', trackFrom: '2026-03-01' }));
    expect(() => clearDue(data, { kind: 'plan', id: 'plan' }, {
      date: '2026-02-01', newId: () => 'unused',
    })).toThrow(NothingToClearError);
    expect(data.holdings[0]).toMatchObject({ trackFrom: '2026-03-01' });
  });

  it('reports missing schedules and guards a failed entry creation without mutating data', () => {
    const data = base();
    expect(() => pendingDues(plan(), '2026-01-01')).not.toThrow();
    expect(() => clearDue(data, { kind: 'plan', id: 'missing' }, {
      date: '2026-01-01', newId: () => 'unused',
    })).toThrow(NotFoundError);
    expect(() => clearDue(data, { kind: 'liability', id: 'missing' }, {
      date: '2026-01-01', newId: () => 'unused',
    })).toThrow(NotFoundError);
    expect(() => clearDue(data, { kind: 'policy', id: 'missing' }, {
      date: '2026-01-01', newId: () => 'unused',
    })).toThrow(NotFoundError);

    const dueData = withPlan();
    expect(() => clearDue(dueData, { kind: 'plan', id: 'plan' }, {
      date: '2026-02-01', newId: () => '',
    })).toThrow('The investment entry was not created.');
    expect(dueData).toEqual(withPlan());
  });

  it('rejects undoing a missing policy payment', () => {
    expect(() => undoClearDue(withPolicy(), { kind: 'policy', id: 'policy' }, 'missing'))
      .toThrow('Policy payment with id "missing" was not found');
  });
});

describe('bulk due handling', () => {
  it('settles missed plan slots without transactions and moves tracking beyond the pending period', () => {
    const otherPlan = plan({ id: 'other-plan', name: 'Other plan' });
    const data = { ...withPlan(plan()), holdings: [plan(), otherPlan] };
    const result = clearPastDues(data, { kind: 'plan', id: 'plan' }, {
      mode: 'settle',
      addSkippedToOpening: true,
    }, { asOf: '2026-03-01', newId: () => 'unused' });
    expect(result.summary).toEqual({
      count: 3,
      amount: 300,
      months: [{ month: '2026-01', amount: 100 }, { month: '2026-02', amount: 100 }, { month: '2026-03', amount: 100 }],
    });
    expect(result.data.transactions).toEqual(data.transactions);
    expect(result.data.holdings[0]).toMatchObject({ opening: 300, trackFrom: '2026-04-01' });
    expect(result.data.holdings[1]).toBe(otherPlan);
    expect(validateIntegrity(result.data)).toEqual([]);
  });

  it('records exactly the overdue plan dues on their slot dates and leaves future slots unchanged', () => {
    const data = withPlan(plan({ stepUpPct: 100 }));
    const result = clearPastDues(data, { kind: 'plan', id: 'plan' }, { mode: 'record' }, {
      asOf: '2026-02-01',
      newId: (() => { let id = 0; return () => `record-${++id}`; })(),
    });
    expect(result.summary).toMatchObject({ count: 2, amount: 200 });
    expect(result.data.holdings[0]?.logs.map(({ date, amount }) => [date, amount]))
      .toEqual([['2026-01-01', 100], ['2026-02-01', 100]]);
    expect(result.data.transactions).toHaveLength(2);
    expect(result.data.transactions.map(({ date }) => date)).toEqual(['2026-01-01', '2026-02-01']);
    expect(validateIntegrity(result.data)).toEqual([]);
  });

  it('settles recurring liabilities at an explicit or amortized balance and ignores historical payments after settlement', () => {
    const value = liability({
      principal: 1_000,
      ratePct: 0,
      startDate: '2026-01-01',
      tenureMonths: 12,
      emi: 300,
      payments: [
        { id: 'before', date: '2026-01-15', amount: 300, note: '', kind: 'EMI' },
        { id: 'after', date: '2026-02-15', amount: 100, note: '', kind: 'EMI' },
      ],
    });

    expect(amortizedBalanceAfter(value, '2026-03-01')).toBe(400);
    expect(loanState({ ...value, settlement: { asOf: '2026-02-01', balance: 800 } }, '2026-01-20').balance).toBe(800);
    expect(loanState({ ...value, settlement: { asOf: '2026-02-01', balance: 800 } }, '2026-03-01'))
      .toEqual({ balance: 700, paidTotal: 400, interestAccrued: 0 });

    const postSettlementPayment = value.payments.find((payment) => payment.id === 'after');
    const settleValue = { ...value, payments: postSettlementPayment ? [postSettlementPayment] : [] };
    const data = withLiability(settleValue);
    const settled = clearPastDues(data, { kind: 'liability', id: value.id }, { mode: 'settle' }, {
      asOf: '2026-03-01', newId: () => 'unused',
    });
    const updated = settled.data.liabilities[0];
    expect(updated?.kind === 'recurring' ? updated.settlement : null).toEqual({ asOf: '2026-03-01', balance: 400 });
    expect(settled.data.transactions).toEqual(data.transactions);
    expect(validateIntegrity(settled.data)).toEqual([]);
  });

  it('records recurring-liability dues by due date and caps each payment at the remaining balance', () => {
    const data = withLiability(liability({ principal: 150, tenureMonths: 3, emi: 100 }));
    const result = clearPastDues(data, { kind: 'liability', id: 'liability' }, { mode: 'record' }, {
      asOf: '2026-03-01',
      newId: (() => { let id = 0; return () => `emi-${++id}`; })(),
    });
    const updated = result.data.liabilities[0];
    expect(updated?.kind === 'recurring'
      ? updated.payments.map(({ date, amount }) => [date, amount])
      : []).toEqual([['2026-02-01', 100], ['2026-03-01', 50]]);
    expect(result.data.transactions).toHaveLength(2);
    expect(validateIntegrity(result.data)).toEqual([]);
  });

  it('marks recurring liability dues through settlement and stops after a zero balance', () => {
    const value = liability({
      settlement: { asOf: '2026-03-01', balance: 0 },
      tenureMonths: 3,
    });
    const schedule = liabilitySchedule(value, '2026-04-01');
    expect(schedule.rows.slice(0, 2).map(({ status, assumed }) => [status, assumed]))
      .toEqual([['paid', true], ['paid', true]]);
    expect(schedule.rows).toHaveLength(2);
  });

  it('records each policy payment on the slot date and settles policy tracking without writes', () => {
    const data = withPolicy();
    const recorded = clearPastDues(data, { kind: 'policy', id: 'policy' }, { mode: 'record' }, {
      asOf: '2026-02-01', newId: (() => { let id = 0; return () => `policy-${++id}`; })(),
    });
    expect(recorded.data.policies[0]?.payments.map(({ date, amount, dueDate }) => [date, amount, dueDate]))
      .toEqual([['2026-01-01', 50, '2026-01-01'], ['2026-02-01', 50, '2026-02-01']]);
    expect(validateIntegrity(recorded.data)).toEqual([]);
    const settled = clearPastDues(data, { kind: 'policy', id: 'policy' }, { mode: 'settle' }, {
      asOf: '2026-02-01', newId: () => 'unused',
    });
    expect(settled.data.transactions).toEqual(data.transactions);
    expect(settled.data.policies[0]?.trackFrom).toBe('2026-03-01');
  });

  it('refuses more than 400 recorded dues and creates nothing', () => {
    const daily = plan({
      frequency: 'daily',
      tenureYears: 2,
      startDate: '2025-01-01',
      trackFrom: '2025-01-01',
    });
    const data = withPlan(daily);
    expect(() => clearPastDues(data, { kind: 'plan', id: daily.id }, { mode: 'record' }, {
      asOf: '2026-02-10',
      newId: () => 'unused',
    })).toThrow(TooManyDuesError);
    expect(data.holdings[0]).toBe(daily);
    expect(data.transactions).toHaveLength(0);
  });

  it('adds a plan and settles its past due slots as one immutable action', () => {
    const data = base();
    const result = addPlanWithHistory(data, {
      name: 'Added late',
      type: 'Mutual fund / SIP',
      frequency: 'monthly',
      amount: 100,
      ratePct: 0,
      stepUpPct: 0,
      tenureYears: 1,
      startDate: '2026-01-01',
      trackFrom: '2026-01-01',
      opening: 0,
      actualValue: null,
      actualValueDate: null,
    }, {
      mode: 'settle',
      asOf: '2026-02-01',
      addSkippedToOpening: true,
      newId: () => 'created-plan',
    });
    expect(result.data.holdings).toHaveLength(1);
    expect(result.data.holdings[0]).toMatchObject({ id: 'created-plan', opening: 200, trackFrom: '2026-03-01' });
    expect(result.summary).toMatchObject({ count: 2, amount: 200 });
    expect(data.holdings).toHaveLength(0);
  });

  it('moves tracking one day after the final slot when an ended plan is settled', () => {
    const data = withPlan(plan({ tenureYears: 1, startDate: '2025-01-01', trackFrom: '2025-01-01' }));
    const result = clearPastDues(data, { kind: 'plan', id: 'plan' }, { mode: 'settle' }, {
      asOf: '2026-01-01', newId: () => 'unused',
    });
    expect(result.data.holdings[0]).toMatchObject({ trackFrom: '2025-12-02' });
  });

  it('rejects invalid settlements and unsupported one-time liability history without mutation', () => {
    const liabilityData = withLiability();
    const originalLiability = liabilityData.liabilities[0];
    expect(() => clearPastDues(liabilityData, { kind: 'liability', id: 'liability' }, {
      mode: 'settle', balance: -1,
    }, { asOf: '2026-03-01', newId: () => 'unused' })).toThrow('Outstanding balance must be zero or more.');
    expect(liabilityData.liabilities[0]).toBe(originalLiability);

    expect(() => addLiabilityWithHistory(base(), {
      kind: 'one-time',
      name: 'One-time',
      type: 'Borrowed money',
      principal: 100,
      ratePct: 0,
      startDate: '2026-01-01',
      dueDate: null,
    }, { mode: 'settle', asOf: '2026-02-01', newId: () => 'one-time' }))
      .toThrow('A recurring liability was not created.');
  });

  it('throws NothingToClearError and preserves identity when bulk clearing has no pending dues', () => {
    const data = withPlan(plan({ startDate: '2026-01-01', trackFrom: '2026-04-01' }));
    expect(() => clearPastDues(data, { kind: 'plan', id: 'plan' }, { mode: 'settle' }, {
      asOf: '2026-03-01',
      newId: () => 'unused',
    })).toThrow(NothingToClearError);
    expect(data.holdings[0]?.trackFrom).toBe('2026-04-01');
  });

  it('adds liability and policy history atomically with past payments', () => {
    const liabilityResult = addLiabilityWithHistory(base(), {
      kind: 'recurring',
      name: 'Old liability',
      type: 'Personal loan',
      principal: 1_000,
      ratePct: 0,
      startDate: '2026-01-01',
      tenureMonths: 12,
      emi: 100,
    }, { mode: 'record', asOf: '2026-03-01', newId: (() => { let id = 0; return () => `new-liability-${++id}`; })() });
    expect(liabilityResult.data.liabilities).toHaveLength(1);
    expect(liabilityResult.data.transactions).toHaveLength(2);
    expect(validateIntegrity(liabilityResult.data)).toEqual([]);

    const policyResult = addPolicyWithHistory(base(), {
      name: 'Old policy',
      insurer: '',
      kind: 'health',
      premium: 50,
      frequency: 'monthly',
      startDate: '2026-01-01',
      status: 'active',
      premiumYears: 1,
      trackFrom: '2026-01-01',
      currentValue: null,
      valueAsOf: null,
    }, { mode: 'record', asOf: '2026-02-01', newId: (() => { let id = 0; return () => `new-policy-${++id}`; })() });
    expect(policyResult.data.policies).toHaveLength(1);
    expect(policyResult.data.transactions).toHaveLength(2);
    expect(validateIntegrity(policyResult.data)).toEqual([]);
  });

  it('clears one due and undoes the linked entry and transaction together', () => {
    const original = withPlan(plan({ tenureYears: 1 }));
    const result = clearDuesThrough(original, { kind: 'plan', id: 'plan' }, '2026-01-01', {
      date: '2026-01-01',
      newId: (() => { let id = 0; return () => `through-${++id}`; })(),
    });
    expect(result.entryIds).toEqual(['through-1']);
    expect(result.data.holdings[0]).toMatchObject({
      kind: 'plan',
      logs: [{ id: 'through-1', date: '2026-01-01', amount: 100, kind: 'Deposit' }],
    });
    expect(result.data.transactions).toHaveLength(1);
    expect(validateIntegrity(result.data)).toEqual([]);
    expect(undoClearDuesThrough(result.data, { kind: 'plan', id: 'plan' }, result.entryIds)).toEqual(original);
  });

  it('clears earlier and selected future dues oldest-first, dated today', () => {
    const original = withPlan(plan({ tenureYears: 1 }));
    expect(duesThroughPreview(original, { kind: 'plan', id: 'plan' }, '2026-03-01', '2026-01-01'))
      .toEqual({ count: 3, amount: 300 });
    const result = clearDuesThrough(original, { kind: 'plan', id: 'plan' }, '2026-03-01', {
      date: '2026-01-01',
      newId: (() => { let id = 0; return () => `through-${++id}`; })(),
    });

    expect(result.entryIds).toEqual(['through-1', 'through-3', 'through-5']);
    const updatedPlan = result.data.holdings.find((holding) => holding.id === 'plan');
    if (!updatedPlan || updatedPlan.kind !== 'plan') throw new Error('Plan missing after clearing.');
    expect(updatedPlan.logs.map(({ id, date }) => [id, date])).toEqual([
      ['through-1', '2026-01-01'],
      ['through-3', '2026-01-01'],
      ['through-5', '2026-01-01'],
    ]);
    expect(result.data.transactions.map((transaction) => transaction.date)).toEqual([
      '2026-01-01', '2026-01-01', '2026-01-01',
    ]);
    expect(validateIntegrity(result.data)).toEqual([]);
    expect(undoClearDuesThrough(result.data, { kind: 'plan', id: 'plan' }, result.entryIds)).toEqual(original);
  });

  it('clears recurring liability dues oldest-first and updates its balance and schedule', () => {
    const original = withLiability(liability({
      principal: 1_200,
      tenureMonths: 12,
      emi: 100,
      startDate: '2026-08-10',
    }));
    const cleared = clearDuesThrough(original, { kind: 'liability', id: 'liability' }, '2026-10-10', {
      date: '2026-10-10',
      newId: (() => { let id = 0; return () => `liability-through-${++id}`; })(),
    });
    const updated = cleared.data.liabilities[0];
    if (!updated || updated.kind !== 'recurring') throw new Error('Expected recurring liability.');
    expect(updated.payments).toHaveLength(2);
    expect(loanState(updated, '2026-10-10').balance).toBe(1_000);
    expect(liabilitySchedule(updated, '2026-10-10').rows.slice(0, 2).map(({ status }) => status))
      .toEqual(['paid', 'paid']);
    expect(cleared.data.transactions.map(({ amount, date, type }) => ({ amount, date, type }))).toEqual([
      { amount: 100, date: '2026-10-10', type: 'expense' },
      { amount: 100, date: '2026-10-10', type: 'expense' },
    ]);
    expect(validateIntegrity(cleared.data)).toEqual([]);
    expect(undoClearDuesThrough(cleared.data, { kind: 'liability', id: 'liability' }, cleared.entryIds))
      .toEqual(original);
  });

  it('does not clear dues from other targets in a mixed data set', () => {
    const other = plan({ id: 'other-plan', name: 'Other plan' });
    const original = {
      ...withPlan(),
      holdings: [plan(), other],
      liabilities: [liability()],
    };
    const result = clearDuesThrough(original, { kind: 'plan', id: 'plan' }, '2026-02-01', {
      date: '2026-02-01',
      newId: (() => { let id = 0; return () => `through-${++id}`; })(),
    });
    const untouchedPlan = result.data.holdings.find((holding) => holding.id === 'other-plan');
    if (!untouchedPlan || untouchedPlan.kind !== 'plan') throw new Error('Other plan missing.');
    expect(untouchedPlan.logs).toEqual([]);
    expect(result.data.liabilities[0]?.payments).toEqual([]);
    expect(result.entryIds).toHaveLength(2);
    expect(validateIntegrity(result.data)).toEqual([]);
  });

  it('rejects more than 400 dues before generating entries or changing data', () => {
    const longLiability = liability({
      principal: 40_100,
      tenureMonths: 401,
      emi: 100,
      startDate: '2026-01-01',
    });
    const original = withLiability(longLiability);
    const lastDate = liabilitySchedule(longLiability, '2026-01-01').rows.at(-1)?.dueDate;
    if (!lastDate) throw new Error('Expected 401 scheduled due slots.');
    const newId = jest.fn(() => 'unused');
    expect(() => clearDuesThrough(original, { kind: 'liability', id: 'liability' }, lastDate, {
      date: '2026-01-01',
      newId,
    })).toThrow(TooManyDuesError);
    expect(newId).not.toHaveBeenCalled();
    expect(original.liabilities[0]?.payments).toEqual([]);
    expect(original.transactions).toEqual([]);
  });

  it('rejects a date with no unpaid dues and leaves the source unchanged', () => {
    const original = withPlan(plan({
      logs: [{ id: 'first', date: '2026-01-01', amount: 100, note: '', kind: 'Deposit' }],
    }));
    expect(() => clearDuesThrough(original, { kind: 'plan', id: 'plan' }, '2026-01-01', {
      date: '2026-02-01',
      newId: () => 'unused',
    })).toThrow(NothingToClearError);
    const unchangedPlan = original.holdings[0];
    if (!unchangedPlan || unchangedPlan.kind !== 'plan') throw new Error('Plan missing.');
    expect(unchangedPlan.logs).toHaveLength(1);
  });

  it('previews only exact scheduled slots and reports an undated one-time liability as empty', () => {
    const planData = withPlan();
    expect(duesThroughPreview(planData, { kind: 'plan', id: 'plan' }, '2026-01-15', '2026-01-01'))
      .toEqual({ count: 0, amount: 0 });

    const undatedData = { ...base(), liabilities: [oneTimeLiability({ dueDate: null })] };
    expect(duesThroughPreview(undatedData, { kind: 'liability', id: 'one-time' }, '2026-01-01', '2026-01-01'))
      .toEqual({ count: 0, amount: 0 });
    expect(() => clearDuesThrough(undatedData, { kind: 'liability', id: 'one-time' }, '2026-01-01', {
      date: '2026-01-01',
      newId: () => 'unused',
    })).toThrow(NothingToClearError);
  });

  it('clears and undoes a policy due through the selected scheduled slot', () => {
    const original = withPolicy();
    const result = clearDuesThrough(original, { kind: 'policy', id: 'policy' }, '2026-01-01', {
      date: '2026-01-01',
      newId: (() => { let id = 0; return () => `policy-through-${++id}`; })(),
    });
    expect(result.data.policies[0]?.payments).toEqual([
      expect.objectContaining({ date: '2026-01-01', dueDate: '2026-01-01', amount: 50 }),
    ]);
    expect(result.data.transactions[0]).toMatchObject({
      type: 'expense',
      amount: 50,
      source: { kind: 'policy-payment', parentId: 'policy', entryId: result.entryIds[0] },
    });
    expect(validateIntegrity(result.data)).toEqual([]);
    expect(undoClearDuesThrough(result.data, { kind: 'policy', id: 'policy' }, result.entryIds))
      .toEqual(original);
  });

  it('reports missing clear-through targets without creating records', () => {
    const data = base();
    expect(() => duesThroughPreview(data, { kind: 'plan', id: 'missing' }, '2026-01-01', '2026-01-01'))
      .toThrow(NotFoundError);
    expect(() => duesThroughPreview(data, { kind: 'liability', id: 'missing' }, '2026-01-01', '2026-01-01'))
      .toThrow(NotFoundError);
    expect(() => duesThroughPreview(data, { kind: 'policy', id: 'missing' }, '2026-01-01', '2026-01-01'))
      .toThrow(NotFoundError);
    expect(data.transactions).toEqual([]);
  });

  it('records actual paid amounts for lower, higher, and invalid plan and policy dues', () => {
    const planData = withPlan();
    const lower = clearDue(planData, { kind: 'plan', id: 'plan' }, {
      date: '2026-01-31', newId: () => 'lower-entry', actualAmount: 75,
    });
    expect(lower.data.holdings[0]).toMatchObject({ kind: 'plan' });
    if (lower.data.holdings[0]?.kind !== 'plan') throw new Error('Plan missing.');
    expect(lower.data.holdings[0].logs[0]?.amount).toBe(75);

    const policyData = withPolicy();
    const higher = clearDue(policyData, { kind: 'policy', id: 'policy' }, {
      date: '2026-01-31', newId: () => 'higher-policy-entry', actualAmount: 75,
    });
    expect(higher.data.policies[0]?.payments[0]?.amount).toBe(75);
    expect(higher.data.transactions[0]?.amount).toBe(75);

    expect(() => clearDue(planData, { kind: 'plan', id: 'plan' }, {
      date: '2026-01-31', newId: () => 'invalid-entry', actualAmount: 0,
    })).toThrow('Paid amount must be greater than zero');
    expect(() => clearDue(planData, { kind: 'plan', id: 'plan' }, {
      date: '2026-01-31', newId: () => 'invalid-entry', actualAmount: 100_000_000_001,
    })).toThrow('Paid amount must be greater than zero');
  });

  it('rejects one-time liability payments above the outstanding balance', () => {
    const data = { ...base(), liabilities: [oneTimeLiability({ principal: 100 })] };
    expect(() => clearDue(data, { kind: 'liability', id: 'one-time' }, {
      date: '2026-01-01', newId: () => 'overpayment', actualAmount: 101,
    })).toThrow('Paid amount exceeds the outstanding liability balance.');
  });

  it('clears and undoes recurring SIP completion maturity with linked transaction', () => {
    const sip = plan({
      id: 'sip-1yr',
      name: '1Y SIP',
      startDate: '2025-02-01',
      trackFrom: '2025-02-01',
      tenureYears: 1,
      opening: 12_000,
    });
    const data = { ...base(), holdings: [sip] };

    const cleared = clearDue(data, { kind: 'maturity', id: 'sip-1yr' }, {
      date: '2026-02-01',
      newId: () => 'sip-payout-1',
    });
    expect(cleared.data.transactions).toHaveLength(1);
    expect(cleared.data.transactions[0]).toMatchObject({
      type: 'income',
      category: 'Withdrawal',
      amount: 12_000,
      date: '2026-02-01',
      source: { kind: 'holding-entry', parentId: 'sip-1yr', entryId: 'sip-payout-1' },
    });

    const undone = undoClearDue(cleared.data, { kind: 'maturity', id: 'sip-1yr' }, cleared.entryId);
    expect(undone.transactions).toHaveLength(0);
    expect(undone.holdings[0]?.logs).toHaveLength(0);
  });
});
