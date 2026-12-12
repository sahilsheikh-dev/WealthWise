import { z } from 'zod';

import { formatINR } from '../lib/format';
import { addDays, addMonths, isValidISO, monthKey, shiftMonth } from './dates';
import { EF_BUCKETS, EF_BUCKET_META } from './efAllocation';
import { solveLoan } from './liability';
import { budgetGroupFor } from './budgetGroups';
import { holdingCapabilities } from './holdingCapabilities';
import { isInsuranceBudgetCategory } from './policyCategories';
import {
  EARNED_INCOME_CATEGORIES,
  NON_EARNED_INCOME_CATEGORIES,
  HOLDING_TYPES,
  LIABILITY_TYPES,
  THEME_IDS,
  type AppData,
  type ISODate,
  type Transaction,
} from './types';

export const SCHEMA_VERSION = 27;

export function makeStopRecurringFormSchema(
  today: ISODate,
  logs: { date: ISODate; kind: 'Deposit' | 'Withdrawal' }[],
) {
  const lastPaidDate = logs
    .filter((entry) => entry.kind === 'Deposit')
    .map((entry) => entry.date)
    .sort()
    .at(-1);
  return z.object({
    stopDate: z.string()
      .refine((value) => isValidISO(value) && value >= '1900-01-01', 'Enter a valid stop date')
      .refine((value) => value <= today, 'Stop date cannot be in the future')
      .refine((value) => !lastPaidDate || value >= lastPaidDate, 'Stop date cannot be before the last paid entry'),
  });
}

const isoDateSchema = z.string().refine(
  (value) => isValidISO(value) && value >= '1900-01-01',
  'Enter a valid date',
);
const idSchema = z.string().min(1);
const moneySchema = z.number().finite().min(-100_000_000_000).max(100_000_000_000);
const frequencySchema = z.enum(['daily', 'weekly', 'monthly', 'yearly']);
const holdingTypeSchema = z.enum(HOLDING_TYPES);
const valuationFields = {
  valuationMethod: z.enum(['balance', 'balanceInterest', 'accrual', 'manual', 'unitsPrice']).optional(),
  ratePct: moneySchema.min(0).max(100).optional(),
  compounding: z.enum(['monthly', 'quarterly', 'halfYearly', 'yearly', 'simple']).optional(),
  maturityDate: isoDateSchema.optional(),
  latestPrice: moneySchema.positive().optional(),
  priceAsOf: isoDateSchema.optional(),
  unitCount: moneySchema.min(0).optional(),
};
const investmentEntrySchema = z.object({
  id: idSchema,
  date: isoDateSchema,
  amount: moneySchema.positive(),
  note: z.string(),
  kind: z.enum(['Deposit', 'Withdrawal']),
  snapshotAdjustment: moneySchema.optional(),
  price: moneySchema.positive().optional(),
});
const liabilityPaymentSchema = z.object({
  id: idSchema,
  date: isoDateSchema,
  amount: moneySchema.positive(),
  note: z.string(),
  kind: z.enum(['EMI', 'Prepayment', 'Payment']),
});

const transactionSchema = z.object({
  id: idSchema,
  type: z.enum(['income', 'expense', 'invest']),
  amount: moneySchema.positive(),
  category: z.string().max(60),
  note: z.string(),
  date: isoDateSchema,
  source: z.object({
    kind: z.enum([
      'holding-entry',
      'liability-payment',
      'liability-closure-charge',
      'policy-payment',
      'liability-origin',
      'budget-income',
      'budget-item',
    ]),
    parentId: idSchema,
    entryId: idSchema,
  }).optional(),
});

const goalSchema = z.object({
  id: idSchema,
  name: z.string(),
  target: moneySchema,
  saved: moneySchema,
  year: z.number().int().finite().min(1900).max(2100),
  auto: z.literal('ef').optional(),
  links: z.array(z.object({
    instrumentId: idSchema,
    share: z.number().finite().min(0.1).max(100).refine((share) => Number.isInteger(share * 10), 'Share must use at most one decimal place').optional(),
  })).default([]),
});

export const manualHoldingSchema = z.object({
  id: idSchema,
  kind: z.literal('manual'),
  name: z.string(),
  type: holdingTypeSchema,
  customTypeName: z.string().trim().min(1).max(30).optional(),
  invested: moneySchema,
  value: moneySchema,
  valueAsOf: isoDateSchema.optional(),
  ...valuationFields,
  logs: z.array(investmentEntrySchema),
}).superRefine((holding, context) => {
  if (holding.valuationMethod === 'accrual' && holding.ratePct === undefined) {
    context.addIssue({ code: 'custom', path: ['ratePct'], message: 'Accrual valuation requires an annual rate' });
  }
  if ((holding.latestPrice === undefined) !== (holding.priceAsOf === undefined)) {
    context.addIssue({ code: 'custom', path: ['priceAsOf'], message: 'Latest price and price date must both be set or both be absent' });
  }
});

export const planHoldingSchema = z.object({
  id: idSchema,
  kind: z.literal('plan'),
  name: z.string(),
  type: holdingTypeSchema,
  customTypeName: z.string().trim().min(1).max(30).optional(),
  ...valuationFields,
  frequency: frequencySchema,
  amount: moneySchema,
  ratePct: moneySchema,
  stepUpPct: moneySchema,
  tenureYears: moneySchema,
  startDate: isoDateSchema,
  trackFrom: isoDateSchema,
  opening: moneySchema,
  actualValue: moneySchema.nullable(),
  actualValueDate: isoDateSchema.nullable(),
  stopDate: isoDateSchema.optional(),
  logs: z.array(investmentEntrySchema),
}).superRefine((holding, context) => {
  if (!holdingCapabilities(holding.type).recurring) {
    context.addIssue({
      code: 'custom',
      path: ['type'],
      message: `${holding.type} does not support a recurring deposit schedule.`,
    });
  }
  if ((holding.actualValue === null) !== (holding.actualValueDate === null)) {
    context.addIssue({
      code: 'custom',
      path: ['actualValueDate'],
      message: 'Actual value and snapshot date must both be set or both be null',
    });
  }
  if ((holding.latestPrice === undefined) !== (holding.priceAsOf === undefined)) {
    context.addIssue({ code: 'custom', path: ['priceAsOf'], message: 'Latest price and price date must both be set or both be absent' });
  }
});

const liabilityBaseSchema = {
  id: idSchema,
  name: z.string(),
  type: z.enum(LIABILITY_TYPES),
  customTypeName: z.string().trim().min(1).max(30).optional(),
  principal: moneySchema.positive(),
  ratePct: moneySchema.min(0).max(100),
  startDate: isoDateSchema,
  payments: z.array(liabilityPaymentSchema),
};
const liabilitySettlementSchema = z.object({
  asOf: isoDateSchema,
  balance: moneySchema.min(0),
});
const liabilityClosureSchema = z.object({
  date: isoDateSchema,
  paymentId: idSchema,
  note: z.string().max(200).optional(),
  chargeTransactionId: idSchema.optional(),
});
const recurringLiabilitySchema = z.object({
  ...liabilityBaseSchema,
  kind: z.literal('recurring'),
  tenureMonths: z.number().int().min(1).max(1200),
  emi: moneySchema.positive(),
  emiStartDate: isoDateSchema.optional(),
  settlement: liabilitySettlementSchema.nullable(),
  closure: liabilityClosureSchema.optional(),
}).superRefine((liability, context) => {
  if (liability.settlement !== null && liability.settlement.asOf < liability.startDate) {
    context.addIssue({ code: 'custom', path: ['settlement', 'asOf'], message: 'Settlement cannot predate the liability start date' });
  }
  if (liability.emiStartDate && liability.emiStartDate < liability.startDate) {
    context.addIssue({ code: 'custom', path: ['emiStartDate'], message: 'EMI start date cannot be before the liability start date' });
  }
  if (liability.closure) {
    if (liability.closure.date < (liability.emiStartDate ?? addMonths(liability.startDate, 1))) {
      context.addIssue({ code: 'custom', path: ['closure', 'date'], message: 'Closure cannot predate the first payment' });
    }
    if (liability.settlement?.asOf !== liability.closure.date || liability.settlement.balance !== 0) {
      context.addIssue({ code: 'custom', path: ['closure'], message: 'Closed liabilities require a zero settlement on the closure date' });
    }
    const payment = liability.payments.find((entry) => entry.id === liability.closure?.paymentId);
    if (!payment || payment.kind !== 'Prepayment' || payment.date !== liability.closure.date) {
      context.addIssue({ code: 'custom', path: ['closure', 'paymentId'], message: 'Closure must reference its dated prepayment' });
    }
  }
  if (liability.payments.some((payment) => payment.kind === 'Payment')) {
    context.addIssue({ code: 'custom', path: ['payments'], message: 'Recurring liabilities use EMI or prepayment entries' });
  }
});
const oneTimeLiabilitySchema = z.strictObject({
  ...liabilityBaseSchema,
  kind: z.literal('one-time'),
  dueDate: isoDateSchema.nullable(),
}).superRefine((liability, context) => {
  if (liability.payments.some((payment) => payment.kind !== 'Payment')) {
    context.addIssue({ code: 'custom', path: ['payments'], message: 'One-time liabilities use Payment entries' });
  }
  if (liability.dueDate !== null && liability.dueDate < liability.startDate) {
    context.addIssue({ code: 'custom', path: ['dueDate'], message: 'Due date cannot be before the liability started' });
  }
});

const policyKindSchema = z.enum(['term-life', 'health', 'life-savings', 'ulip', 'motor', 'home', 'other']);
const policyPaymentSchema = z.object({
  id: idSchema,
  date: isoDateSchema,
  amount: moneySchema.positive(),
  note: z.string(),
  dueDate: isoDateSchema.optional(),
});
export const policySchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(40),
  insurer: z.string().max(40),
  kind: policyKindSchema,
  premium: moneySchema.positive().max(10_000_000),
  frequency: z.enum(['monthly', 'quarterly', 'half-yearly', 'yearly', 'once', 'custom']),
  customIntervalMonths: z.number().int().min(1).max(120).optional(),
  startDate: isoDateSchema,
  status: z.enum(['active', 'lapsed', 'matured', 'cancelled']),
  policyNumber: z.string().max(30).optional(),
  sumAssured: moneySchema.min(0).max(100_000_000_000).optional(),
  endDate: isoDateSchema.optional(),
  nominee: z.string().max(40).optional(),
  note: z.string().max(120).optional(),
  premiumYears: z.number().int().min(1).max(80),
  trackFrom: isoDateSchema,
  currentValue: moneySchema.min(0).max(100_000_000_000).nullable(),
  valueAsOf: isoDateSchema.nullable(),
  payments: z.array(policyPaymentSchema),
}).superRefine((policy, context) => {
  if (policy.endDate !== undefined && policy.endDate <= policy.startDate) {
    context.addIssue({ code: 'custom', path: ['endDate'], message: 'End date must be after the policy started' });
  }
  const savingsKind = policy.kind === 'life-savings' || policy.kind === 'ulip';
  if (!savingsKind && policy.currentValue !== null) {
    context.addIssue({ code: 'custom', path: ['currentValue'], message: 'Only savings policies can have a current value' });
  }
  if ((policy.currentValue === null) !== (policy.valueAsOf === null)) {
    context.addIssue({ code: 'custom', path: ['valueAsOf'], message: 'Current value and value date must both be set or both be null' });
  }
  if (policy.frequency === 'custom' && policy.customIntervalMonths === undefined) {
    context.addIssue({ code: 'custom', path: ['customIntervalMonths'], message: 'Custom frequency requires an interval in months.' });
  }
});

const expenseBudgetCategories = [
  'Living', 'Food', 'Transport', 'Family', 'Shopping', 'Health', 'Bills', 'Education',
  'EMI', 'Insurance', 'Insurance premium', 'Term life premium', 'Health premium',
  'Motor premium', 'Home premium', 'Festival', 'Donation', 'Gifts', 'Other', 'Eating out',
  'Entertainment', 'Fashion', 'Culture', 'Unexpected', 'Rent', 'Utilities', 'Recharge',
  'Subscriptions', 'Personal spending', 'Travel',
] as const;
const investmentBudgetCategories = ['Mutual fund / SIP', 'Stocks / ETF', 'Real estate', 'Fixed deposit / RD', 'Gold / Silver', 'Other investments'] as const;
export const BUDGET_CATEGORIES = [
  ...expenseBudgetCategories.filter((category) => category !== 'Other'),
  'Other',
  ...investmentBudgetCategories,
] as const;
const budgetIncomeFrequencySchema = z.enum(['monthly', 'quarterly', 'half-yearly', 'yearly', 'once', 'custom']).optional();
const budgetItemFrequencySchema = z.enum(['monthly', 'quarterly', 'half-yearly', 'yearly', 'once', 'custom']).optional();
const budgetFirstDueMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional();
const budgetRecurrenceIntervalSchema = z.strictObject({
  unit: z.enum(['days', 'weeks', 'months', 'years']),
  count: z.number().int().min(1).max(9999),
});
const budgetIncomeSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(40),
  category: z.string().trim().min(1).max(60),
  amount: moneySchema.positive().max(1_000_000_000),
  day: z.number().int().min(1).max(31).optional(),
  frequency: budgetIncomeFrequencySchema,
  firstDueMonth: budgetFirstDueMonthSchema,
  customInterval: budgetRecurrenceIntervalSchema.optional(),
}).superRefine((item, context) => {
  const frequency = item.frequency ?? 'monthly';
  if (frequency !== 'monthly' && item.firstDueMonth === undefined) {
    context.addIssue({ code: 'custom', path: ['firstDueMonth'], message: 'Choose the first due month.' });
  }
  if (frequency === 'custom') {
    if (item.day === undefined) {
      context.addIssue({ code: 'custom', path: ['day'], message: 'Choose a due day for custom intervals.' });
    }
    if (item.customInterval === undefined) {
      context.addIssue({ code: 'custom', path: ['customInterval'], message: 'Choose a custom recurrence interval.' });
    }
  } else if (item.customInterval !== undefined) {
    context.addIssue({
      code: 'custom',
      path: ['customInterval'],
      message: 'Custom interval details are only valid for custom Budget income.',
    });
  }
});
const budgetOtherIncomeSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1).max(40),
  category: z.string().min(1).max(60),
  amount: moneySchema.positive().max(1_000_000_000),
  day: z.number().int().min(1).max(31).optional(),
});
const budgetDueDaySchema = z.number().int().min(1).max(31).optional();
const budgetItemSchedulingFields = {
  frequency: budgetItemFrequencySchema,
  firstDueMonth: budgetFirstDueMonthSchema,
  customInterval: budgetRecurrenceIntervalSchema.optional(),
  carryForward: z.boolean().optional(),
  snapshotPlanned: moneySchema.min(0).max(1_000_000_000).optional(),
};
function validateBudgetItemScheduling(
  item: {
    mode: 'amount' | 'percent';
    frequency?: 'monthly' | 'quarterly' | 'half-yearly' | 'yearly' | 'once' | 'custom';
    firstDueMonth?: string;
    dueDay?: number;
    customInterval?: { unit: 'days' | 'weeks' | 'months' | 'years'; count: number };
    snapshotPlanned?: number;
  },
  context: z.RefinementCtx,
): void {
  const frequency = item.frequency ?? 'monthly';
  if (frequency !== 'monthly' && item.firstDueMonth === undefined) {
    context.addIssue({ code: 'custom', path: ['firstDueMonth'], message: 'Choose the first due month.' });
  }
  if (item.mode === 'percent' && frequency !== 'monthly') {
    context.addIssue({ code: 'custom', path: ['frequency'], message: 'Percent items can only be monthly.' });
  }
  if (frequency === 'custom') {
    if (item.dueDay === undefined) {
      context.addIssue({ code: 'custom', path: ['dueDay'], message: 'Choose a due day for custom intervals.' });
    }
    if (item.customInterval === undefined) {
      context.addIssue({ code: 'custom', path: ['customInterval'], message: 'Choose a custom recurrence interval.' });
    }
  } else if (item.customInterval !== undefined || item.snapshotPlanned !== undefined) {
    context.addIssue({
      code: 'custom',
      path: ['customInterval'],
      message: 'Custom interval details are only valid for custom Budget items.',
    });
  }
}
const budgetSectionSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1).max(30).refine((name) => name === name.trim()),
  type: z.enum(['spend', 'invest']),
  system: z.enum(['income', 'debt', 'insurance']).optional(),
}).superRefine((section, context) => {
  const systemSections = {
    income: { id: 'income', name: 'Income' },
    debt: { id: 'debt-repayments', name: 'Debt repayments' },
    insurance: { id: 'insurance', name: 'Insurance' },
  } as const;
  if (section.system) {
    const expected = systemSections[section.system];
    if (section.id !== expected.id || section.name !== expected.name || section.type !== 'spend') {
      context.addIssue({ code: 'custom', path: [], message: 'System section identity and type cannot be changed' });
    }
  }
});
const budgetItemSchema = z.strictObject({
  id: idSchema,
  sectionId: idSchema,
  name: z.string().min(1).max(30).refine((name) => name === name.trim()),
  mode: z.enum(['amount', 'percent']),
  value: moneySchema.min(0).max(1_000_000_000),
  dueDay: budgetDueDaySchema,
  ...budgetItemSchedulingFields,
  holdingId: idSchema.optional(),
}).superRefine((item, context) => {
  if (item.mode === 'percent' && item.value > 100) {
    context.addIssue({ code: 'custom', path: ['value'], message: 'Percent cannot exceed 100%' });
  }
  validateBudgetItemScheduling(item, context);
});
const budgetPlanSchema = z.object({
  incomes: z.array(budgetIncomeSchema).max(1000),
  sections: z.array(budgetSectionSchema).max(12),
  items: z.array(budgetItemSchema).max(100),
  repeatMonthly: z.boolean(),
  repeatFrom: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).nullable(),
}).superRefine((plan, context) => {
  const sectionIds = new Set<string>();
  const sectionNames = new Set<string>();
  plan.sections.forEach((section, index) => {
    if (sectionIds.has(section.id)) context.addIssue({ code: 'custom', path: ['sections', index, 'id'], message: 'Section IDs must be unique' });
    if (sectionNames.has(section.name.toLowerCase())) context.addIssue({ code: 'custom', path: ['sections', index, 'name'], message: 'Section names must be unique' });
    sectionIds.add(section.id);
    sectionNames.add(section.name.toLowerCase());
  });
  const systemIds = new Set(plan.sections.filter((section) => section.system).map((section) => section.id));
  const itemIds = new Set<string>();
  const itemNames = new Set<string>();
  const itemCounts = new Map<string, number>();
  plan.items.forEach((item, index) => {
    if (item.snapshotPlanned !== undefined) {
      context.addIssue({ code: 'custom', path: ['items', index, 'snapshotPlanned'], message: 'Plan items cannot contain a frozen month total.' });
    }
    const section = plan.sections.find((row) => row.id === item.sectionId);
    const isInsuranceSection = section?.system === 'insurance';
    if (!sectionIds.has(item.sectionId)) context.addIssue({ code: 'custom', path: ['items', index, 'sectionId'], message: 'Choose an existing section' });
    if (itemIds.has(item.id)) context.addIssue({ code: 'custom', path: ['items', index, 'id'], message: 'Item IDs must be unique' });
    if (itemNames.has(item.name.toLowerCase())) context.addIssue({ code: 'custom', path: ['items', index, 'name'], message: 'Budget item names must be unique' });
    if (systemIds.has(item.sectionId) && !isInsuranceSection) context.addIssue({ code: 'custom', path: ['items', index, 'sectionId'], message: 'System sections cannot contain editable budget items' });
    if (item.carryForward && (
      section?.type !== 'spend'
      || section.system !== undefined
      || item.frequency === 'once'
      || isInsuranceBudgetCategory(item.name)
    )) {
      context.addIssue({
        code: 'custom',
        path: ['items', index, 'carryForward'],
        message: 'Carry-forward is only available for recurring expense items.',
      });
    }
    const builtInSection = budgetGroupFor(item.name);
    if (builtInSection && builtInSection.id !== item.sectionId) {
      context.addIssue({ code: 'custom', path: ['items', index, 'sectionId'], message: `${item.name} belongs to ${builtInSection.name}` });
    }
    itemIds.add(item.id);
    itemNames.add(item.name.toLowerCase());
    itemCounts.set(item.sectionId, (itemCounts.get(item.sectionId) ?? 0) + 1);
  });
  for (const [sectionId, count] of itemCounts) {
    if (count > 40) context.addIssue({ code: 'custom', path: ['items'], message: `Section ${sectionId} exceeds 40 items` });
  }
  const duplicateSystemSections = plan.sections.filter((section) => section.system)
    .map((section) => section.system);
  if (new Set(duplicateSystemSections).size !== duplicateSystemSections.length) {
    context.addIssue({ code: 'custom', path: ['sections'], message: 'System sections must be unique' });
  }
});
const monthBudgetSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  source: z.enum(['plan', 'custom']),
  incomes: z.array(budgetIncomeSchema).max(1000),
  otherIncomes: z.array(budgetOtherIncomeSchema).max(1000).optional(),
  sections: z.array(budgetSectionSchema).max(12),
  items: z.array(budgetItemSchema).max(100),
  linkedIncluded: z.boolean().optional(),
}).superRefine((budget, context) => {
  const sectionIds = new Set<string>();
  const sectionNames = new Set<string>();
  const sectionSystemIds = new Set<string>();
  budget.sections.forEach((section, index) => {
    if (sectionIds.has(section.id)) context.addIssue({ code: 'custom', path: ['sections', index, 'id'], message: 'Section IDs must be unique' });
    if (sectionNames.has(section.name.toLowerCase())) context.addIssue({ code: 'custom', path: ['sections', index, 'name'], message: 'Section names must be unique' });
    sectionIds.add(section.id);
    sectionNames.add(section.name.toLowerCase());
    if (section.system) sectionSystemIds.add(section.id);
  });
  const names = new Set<string>();
  const ids = new Set<string>();
  const itemCounts = new Map<string, number>();
  budget.items.forEach((item, index) => {
    const section = budget.sections.find((row) => row.id === item.sectionId);
    const isInsuranceSection = section?.system === 'insurance';
    if (!sectionIds.has(item.sectionId)) context.addIssue({ code: 'custom', path: ['items', index, 'sectionId'], message: 'Choose an existing section' });
    if (ids.has(item.id)) context.addIssue({ code: 'custom', path: ['items', index, 'id'], message: 'Item IDs must be unique' });
    if (names.has(item.name.toLowerCase())) context.addIssue({ code: 'custom', path: ['items', index, 'name'], message: 'Budget item names must be unique' });
    if (sectionSystemIds.has(item.sectionId) && !isInsuranceSection) context.addIssue({ code: 'custom', path: ['items', index, 'sectionId'], message: 'System sections cannot contain editable budget items' });
    if (item.carryForward && (
      section?.type !== 'spend'
      || section.system !== undefined
      || item.frequency === 'once'
      || isInsuranceBudgetCategory(item.name)
    )) {
      context.addIssue({
        code: 'custom',
        path: ['items', index, 'carryForward'],
        message: 'Carry-forward is only available for recurring expense items.',
      });
    }
    const builtInSection = budgetGroupFor(item.name);
    if (builtInSection && builtInSection.id !== item.sectionId) {
      context.addIssue({ code: 'custom', path: ['items', index, 'sectionId'], message: `${item.name} belongs to ${builtInSection.name}` });
    }
    ids.add(item.id);
    names.add(item.name.toLowerCase());
    itemCounts.set(item.sectionId, (itemCounts.get(item.sectionId) ?? 0) + 1);
  });
  for (const [sectionId, count] of itemCounts) {
    if (count > 40) context.addIssue({ code: 'custom', path: ['items'], message: `Section ${sectionId} exceeds 40 items` });
  }
  const systems = budget.sections.filter((section) => section.system).map((section) => section.system);
  if (new Set(systems).size !== systems.length) {
    context.addIssue({ code: 'custom', path: ['sections'], message: 'System sections must be unique' });
  }
});
const budgetSchema = z.object({
  plannedIncome: moneySchema.positive().max(1_000_000_000).nullable(),
  lines: z.array(z.object({
    category: z.string().min(1).max(60),
    planned: moneySchema.min(0).max(1_000_000_000),
    dueDay: budgetDueDaySchema,
  })).default([]),
}).superRefine((budget, context) => {
  const seen = new Set<string>();
  budget.lines.forEach((line, index) => {
    if (seen.has(line.category)) {
      context.addIssue({ code: 'custom', path: ['lines', index, 'category'], message: 'Budget categories must be unique' });
    }
    seen.add(line.category);
  });
});

const settingsSchema = z.object({
  name: z.string().max(40),
  theme: z.enum(THEME_IDS),
  monthlySalary: z.number().finite().min(0.01).max(1_000_000_000).nullable(),
  onboarded: z.boolean(),
});

export const efAllocationSchema = z.record(
  idSchema,
  z.number().finite().min(0).max(100).refine((value) => Number.isInteger(value * 100)),
).refine((allocation) => {
  const total = Object.values(allocation).reduce((sum, value) => sum + value, 0);
  return Math.abs(Number(total.toFixed(2)) - 100) < 0.005;
}, { message: 'Percentages must add up to 100%', path: ['total'] }).nullable().optional();

export const efCustomBucketSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1).max(24).refine((name) => name === name.trim()),
  access: z.enum(['instant', 'days', 'slow']),
  marketLinked: z.boolean(),
});

export const efCustomBucketsSchema = z.array(efCustomBucketSchema).max(8).superRefine((buckets, context) => {
  const names = new Set(EF_BUCKETS.map((id) => EF_BUCKET_META[id].label.trim().toLowerCase()));
  const ids = new Set<string>(EF_BUCKETS);
  buckets.forEach((bucket, index) => {
    const normalizedName = bucket.name.trim().toLowerCase();
    if (normalizedName.length === 0) {
      context.addIssue({ code: 'custom', path: [index, 'name'], message: 'Name must not be empty' });
    }
    if (names.has(normalizedName)) {
      context.addIssue({ code: 'custom', path: [index, 'name'], message: 'Custom option names must be unique and differ from fixed options' });
    }
    if (ids.has(bucket.id)) {
      context.addIssue({ code: 'custom', path: [index, 'id'], message: 'Bucket IDs must be unique' });
    }
    names.add(normalizedName);
    ids.add(bucket.id);
  });
});
export const efBucketLinksSchema = z.record(idSchema, z.array(idSchema).max(10));

export const appDataSchema = z.object({
  settings: settingsSchema,
  transactions: z.array(transactionSchema),
  goals: z.array(goalSchema),
  holdings: z.array(z.discriminatedUnion('kind', [manualHoldingSchema, planHoldingSchema])),
  liabilities: z.array(z.discriminatedUnion('kind', [recurringLiabilitySchema, oneTimeLiabilitySchema])),
  policies: z.array(policySchema),
  budget: budgetSchema.nullable(),
  budgetPlan: budgetPlanSchema.nullable(),
  monthBudgets: z.array(monthBudgetSchema).optional(),
  efAllocation: efAllocationSchema,
  efCustomBuckets: efCustomBucketsSchema,
  efBucketLinks: efBucketLinksSchema,
});

export type AppDataSchemaOutput = z.infer<typeof appDataSchema>;
type Assert<T extends true> = T;
type SchemaMatchesAppData = AppDataSchemaOutput extends AppData
  ? AppData extends AppDataSchemaOutput
    ? true
    : false
  : false;
export type AppDataSchemaMatchesAppData = Assert<SchemaMatchesAppData>;

export const TRANSACTION_CATEGORIES = {
  expense: [
    'Living', 'Food', 'Transport', 'Family', 'EMI', 'Insurance', 'Shopping', 'Health',
    'Insurance premium', 'Term life premium', 'Health premium', 'Motor premium', 'Home premium',
    'Bills', 'Education', 'Festival', 'Donation', 'Gifts', 'Other', 'Eating out',
    'Entertainment', 'Fashion', 'Culture', 'Unexpected', 'Rent', 'Utilities', 'Recharge',
    'Subscriptions', 'Personal spending', 'Travel',
  ],
  income: ['Salary', 'Freelance', 'Rental', 'Business', 'Interest', 'Withdrawal', 'Borrowed', 'Loan proceeds', 'Own funds', 'Other'],
  invest: ['Mutual fund / SIP', 'Stocks / ETF', 'Real estate', 'Fixed deposit / RD', 'Gold / Silver', 'Other investments', 'Other'],
} as const satisfies Record<Transaction['type'], readonly string[]>;

export const INVESTMENT_FORM_CATEGORIES = TRANSACTION_CATEGORIES.invest
  .filter((category) => category !== 'Other');
export const CUSTOM_EXPENSE_CATEGORY_SENTINEL = '__custom-expense-category__';
export const CUSTOM_INCOME_CATEGORY_SENTINEL = '__custom-income-category__';

export { EARNED_INCOME_CATEGORIES };
export { NON_EARNED_INCOME_CATEGORIES };

type MoneyOptions = {
  minimum?: number;
  maximum?: number;
  minimumMessage?: string;
  maximumMessage?: string;
};

function requiredMoneyInputSchema(options: MoneyOptions) {
  return z.string()
    .trim()
    .transform((input) => input.replaceAll(',', ''))
    .refine((input) => /^\d+(\.\d{1,2})?$/.test(input), 'Enter an amount like 1500 or 1500.50')
    .transform((input) => Math.round(Number(input) * 100) / 100)
    .refine((amount) => amount >= (options.minimum ?? 0), options.minimumMessage ?? 'Amount must be greater than zero')
    .refine((amount) => amount <= (options.maximum ?? Number.MAX_SAFE_INTEGER), options.maximumMessage ?? 'Amount is too large');
}

function optionalMoneyInputSchema(options: MoneyOptions) {
  return z.union([z.literal('').transform(() => undefined), requiredMoneyInputSchema(options)]).optional();
}

function moneyInputSchema(options: MoneyOptions & { optional: true }): ReturnType<typeof optionalMoneyInputSchema>;
function moneyInputSchema(options: MoneyOptions & { optional?: false }): ReturnType<typeof requiredMoneyInputSchema>;
function moneyInputSchema(options: MoneyOptions & { optional?: boolean }) {
  return options.optional ? optionalMoneyInputSchema(options) : requiredMoneyInputSchema(options);
}

function dateInputSchema(message = 'Enter a valid date') {
  return z.string().refine(isValidISO, message);
}

const amountInputSchema = moneyInputSchema({
  minimum: 0.01,
  maximum: 100_000_000,
  minimumMessage: 'Amount must be greater than zero',
  maximumMessage: 'Amount is too large',
});

export function makeTransactionFormSchema(
  today: ISODate,
  legacyCategories: Partial<Record<Transaction['type'], readonly string[]>> = {},
  options: {
    instruments: { id: string }[];
    withdrawable: Record<string, number>;
    mode: 'create' | 'edit-unlinked' | 'edit-linked';
    allowUnlinkedInvestment?: boolean;
    budgetCategoriesForMonth?: (type: 'income' | 'expense' | 'invest', date: ISODate) => readonly string[];
  } = { instruments: [], withdrawable: {}, mode: 'create' },
) {
  const latestMonth = shiftMonth(monthKey(today), 24);
  return z.object({
    amount: amountInputSchema,
    date: dateInputSchema()
      .refine((date) => !isValidISO(date) || date.slice(0, 7) <= latestMonth, 'Date cannot be more than 24 months ahead'),
    note: z.string().trim().max(60, 'Keep the note under 60 characters'),
    type: z.enum(['income', 'expense', 'invest']),
    category: z.string(),
    customCategory: z.string().trim().max(60, 'Keep the category under 60 characters').optional(),
    instrumentId: z.string().trim().optional().transform((id) => id || undefined),
    linkToPolicy: z.boolean().optional(),
  }).superRefine((value, context) => {
    const allowedCategories: readonly string[] = TRANSACTION_CATEGORIES[value.type];
    const customBudgetCategories = options.budgetCategoriesForMonth?.(value.type, value.date) ?? [];
    const customExpense = value.type === 'expense' && value.category === CUSTOM_EXPENSE_CATEGORY_SENTINEL;
    const customIncome = value.type === 'income' && value.category === CUSTOM_INCOME_CATEGORY_SENTINEL;
    if (!customExpense && !customIncome && (
      !allowedCategories.includes(value.category) &&
      !legacyCategories[value.type]?.includes(value.category) &&
      !customBudgetCategories.includes(value.category)
    )) {
      context.addIssue({ code: 'custom', path: ['category'], message: 'Choose a category' });
    }
    if (customExpense && (!value.customCategory || value.customCategory.length > 30)) {
      context.addIssue({ code: 'custom', path: ['customCategory'], message: 'Enter a category' });
    }
    if (customIncome && !value.customCategory) {
      context.addIssue({ code: 'custom', path: ['customCategory'], message: 'Enter an income category' });
    }

    const instrumentId = value.instrumentId;
    const isInstrumentType = value.type === 'invest';
    const isWithdrawal = value.type === 'income' && value.category === 'Withdrawal';
    const maySelectInstrument = isInstrumentType || isWithdrawal;
    const requiredForMode = options.mode !== 'edit-unlinked'
      && !options.allowUnlinkedInvestment
      && isInstrumentType;
    const instruments = options.instruments.map((item) => item.id);

    if (instrumentId !== undefined && (!maySelectInstrument || options.mode === 'edit-unlinked' && !isInstrumentType)) {
      context.addIssue({ code: 'custom', path: ['instrumentId'], message: 'This transaction cannot be linked to an investment' });
      return;
    }
    if (requiredForMode && isInstrumentType && instrumentId === undefined) {
      context.addIssue({ code: 'custom', path: ['instrumentId'], message: 'Choose where this is invested' });
    } else if (instrumentId !== undefined && isInstrumentType && !instruments.includes(instrumentId)) {
      context.addIssue({ code: 'custom', path: ['instrumentId'], message: 'Choose an investment' });
    }

    if (options.mode !== 'edit-unlinked' && isWithdrawal && instrumentId === undefined) {
      context.addIssue({ code: 'custom', path: ['instrumentId'], message: 'Choose what you withdrew from' });
    } else if (isWithdrawal && instrumentId !== undefined) {
      const available = options.withdrawable[instrumentId];
      if (available === undefined) {
        context.addIssue({ code: 'custom', path: ['instrumentId'], message: 'Choose what you withdrew from' });
      } else if (value.amount > available) {
        context.addIssue({
          code: 'custom',
          path: ['amount'],
          message: `Exceeds the current value of ${formatINR(available)}`,
        });
      }

    }

    if (
      instrumentId !== undefined &&
      options.mode === 'edit-unlinked' &&
      !isInstrumentType
    ) {
      context.addIssue({ code: 'custom', path: ['instrumentId'], message: 'Only investment transactions can be linked' });
    }
  }).transform((value) => {
    const { customCategory, ...transaction } = value;
    return {
      ...transaction,
      category: (value.type === 'expense' && value.category === CUSTOM_EXPENSE_CATEGORY_SENTINEL)
        || (value.type === 'income' && value.category === CUSTOM_INCOME_CATEGORY_SENTINEL)
        ? customCategory ?? ''
        : value.category,
    };
  });
}

export function makeBudgetItemEditSchema() {
  const daySchema = z.union([
    z.literal('').transform(() => undefined),
    z.string()
      .regex(/^\d+$/, 'Enter a day from 1 to 31')
      .transform(Number)
      .refine((day) => Number.isInteger(day) && day >= 1 && day <= 31, 'Enter a day from 1 to 31'),
  ]).optional();
  return z.object({
    amount: requiredMoneyInputSchema({
      minimum: 0,
      maximum: 1_000_000_000,
      minimumMessage: 'Amount cannot be negative',
      maximumMessage: 'Amount is too large',
    }),
    day: daySchema,
    scope: z.enum(['month', 'following']),
  });
}

export function makeBudgetSectionFormSchema() {
  return z.object({
    name: z.string().trim().min(1, 'Enter a section name').max(30, 'Keep the name under 30 characters'),
    type: z.enum(['spend', 'invest']),
    scope: z.enum(['month', 'following']),
  });
}

export function makeMonthAllocationFormSchema(
  mode: 'shortfall' | 'surplus',
  options: { liabilityIds: string[]; instrumentIds: string[]; maximumAmount: number },
) {
  const kinds = mode === 'shortfall'
    ? ['borrowed', 'loan-proceeds', 'withdrawal', 'own-funds'] as const
    : ['invest', 'liability'] as const;
  return z.object({
    allocationKind: z.enum(kinds),
    amount: moneyInputSchema({
      minimum: 0.01,
      maximum: options.maximumAmount,
      maximumMessage: 'Amount exceeds the remaining balance',
    }),
    targetId: z.string(),
    lenderName: z.string().trim().max(40, 'Keep the lender name under 40 characters'),
    note: z.string().trim().max(60, 'Keep the note under 60 characters'),
  }).superRefine((value, context) => {
    if (value.allocationKind === 'borrowed' && !value.lenderName) {
      context.addIssue({ code: 'custom', path: ['lenderName'], message: 'Enter who lent you the money' });
    }
    if ((value.allocationKind === 'loan-proceeds' || value.allocationKind === 'liability') &&
      !options.liabilityIds.includes(value.targetId)) {
      context.addIssue({ code: 'custom', path: ['targetId'], message: 'Choose a liability' });
    }
    if ((value.allocationKind === 'withdrawal' || value.allocationKind === 'invest') &&
      !options.instrumentIds.includes(value.targetId)) {
      context.addIssue({ code: 'custom', path: ['targetId'], message: 'Choose a savings or investment' });
    }
  });
}

export type TransactionFormInput = z.input<ReturnType<typeof makeTransactionFormSchema>>;
export type TransactionFormOutput = z.output<ReturnType<typeof makeTransactionFormSchema>>;
export type MonthAllocationFormInput = z.input<ReturnType<typeof makeMonthAllocationFormSchema>>;
export type MonthAllocationFormOutput = z.output<ReturnType<typeof makeMonthAllocationFormSchema>>;

const holdingTypeFormSchema = z.enum(HOLDING_TYPES);
const customTypeNameFormSchema = z.string().trim()
  .max(30, 'Enter a custom type name up to 30 characters')
  .default('');
const frequencyFormSchema = z.enum(['daily', 'weekly', 'monthly', 'yearly']);
const valuationMethodFormSchema = z.enum(['balance', 'balanceInterest', 'accrual', 'manual', 'unitsPrice']);
const compoundingFormSchema = z.enum(['monthly', 'quarterly', 'halfYearly', 'yearly', 'simple']);
const optionalRate = (max: number, message: string, emptyZero = false) => {
  const rate = z.string().trim()
    .refine((value) => /^\d+(\.\d{1,2})?$/.test(value), message)
    .transform((value) => Math.round(Number(value) * 100) / 100)
    .refine((value) => value >= 0 && value <= max, message);
  return emptyZero ? z.union([z.literal('').transform(() => 0), rate]) : rate;
};

export function makePlanFormSchema(
  today: ISODate,
  ctx: { otherNames: string[]; earliestLogDate: ISODate | null },
) {
  return z.object({
    name: z.string().trim().min(1, 'Enter a name up to 40 characters').max(40, 'Enter a name up to 40 characters')
      .refine((name) => !ctx.otherNames.some((other) => other.toLocaleLowerCase() === name.toLocaleLowerCase()), 'A holding with this name already exists'),
    type: holdingTypeFormSchema,
    customTypeName: customTypeNameFormSchema,
    frequency: frequencyFormSchema,
    amount: moneyInputSchema({ minimum: 0.01, maximum: 10_000_000, maximumMessage: 'Amount is too large' }),
    ratePct: optionalRate(30, 'Enter a rate between 0 and 30'),
    valuationMethod: valuationMethodFormSchema.default('manual'),
    compounding: compoundingFormSchema.default('yearly'),
    maturityDate: z.string().trim().default(''),
    stepUpPct: optionalRate(50, 'Enter a step-up between 0 and 50', true),
    tenureYears: z.string().trim().refine((value) => /^\d+$/.test(value), 'Enter whole years from 1 to 50')
      .transform(Number).refine((value) => value >= 1 && value <= 50, 'Enter whole years from 1 to 50'),
    startDate: dateInputSchema().refine((date) => !isValidISO(date) || date <= addDays(today, 366), 'Start date is too far ahead'),
    trackFrom: z.string().trim(),
    opening: moneyInputSchema({ minimum: 0, maximum: 10_000_000_000, optional: true }),
    actualValue: moneyInputSchema({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER, optional: true }),
    actualValueDate: z.string().trim(),
    latestPrice: z.union([z.literal(''), moneyInputSchema({ minimum: 0.0001, maximum: 10_000_000_000 })])
      .default('').transform((val) => val === '' ? undefined : val),
    priceAsOf: z.string().trim().default(''),
    unitCount: z.union([
      z.literal(''),
      z.string().trim()
        .refine((v) => /^\d+(\.\d{1,6})?$/.test(v), 'Enter a valid unit count')
        .transform(Number)
        .refine((v) => v >= 0 && v <= 10_000_000_000, 'Unit count is out of range'),
    ]).default('').transform((val) => val === '' ? undefined : val),
  }).transform((value) => ({
    ...value,
    customTypeName: value.type === 'Custom' && value.customTypeName ? value.customTypeName : undefined,
    trackFrom: value.trackFrom || value.startDate,
    opening: value.opening ?? 0,
    actualValue: value.actualValue ?? null,
    actualValueDate: value.actualValueDate || null,
    maturityDate: value.maturityDate || undefined,
    latestPrice: value.latestPrice,
    priceAsOf: value.latestPrice !== undefined ? (value.priceAsOf || today) : undefined,
    unitCount: value.unitCount,
  })).superRefine((value, context) => {
    if (value.type === 'Custom' && !value.customTypeName) {
      context.addIssue({ code: 'custom', path: ['customTypeName'], message: 'Enter a custom type name up to 30 characters' });
    }
    if (!holdingCapabilities(value.type).recurring) {
      context.addIssue({
        code: 'custom',
        path: ['type'],
        message: `${value.type} does not support a recurring deposit schedule.`,
      });
    }
    if (isValidISO(value.trackFrom) && value.trackFrom < value.startDate) {
      context.addIssue({ code: 'custom', path: ['trackFrom'], message: "Tracking can't start before the plan" });
    } else if (value.trackFrom && !isValidISO(value.trackFrom)) {
      context.addIssue({ code: 'custom', path: ['trackFrom'], message: 'Enter a valid date' });
    }
    if (value.actualValue !== null && value.actualValueDate === null) {
      context.addIssue({ code: 'custom', path: ['actualValueDate'], message: 'Enter the date for this value' });
    } else if (value.actualValue === null && value.actualValueDate !== null) {
      context.addIssue({ code: 'custom', path: ['actualValue'], message: 'Enter the value for this date' });
    }
    if (value.actualValueDate !== null) {
      if (!isValidISO(value.actualValueDate)) {
        context.addIssue({ code: 'custom', path: ['actualValueDate'], message: 'Enter a valid date' });
      } else if (value.actualValueDate > today) {
        context.addIssue({ code: 'custom', path: ['actualValueDate'], message: 'Date cannot be in the future' });
      } else if (value.actualValueDate < value.startDate) {
        context.addIssue({ code: 'custom', path: ['actualValueDate'], message: 'Value date is before the plan started' });
      }
      if (value.maturityDate && (!isValidISO(value.maturityDate) || value.maturityDate < value.startDate)) {
        context.addIssue({ code: 'custom', path: ['maturityDate'], message: 'Enter a maturity date on or after the plan start date' });
      }
    }
    if (ctx.earliestLogDate && value.startDate > ctx.earliestLogDate) {
      context.addIssue({ code: 'custom', path: ['startDate'], message: 'A logged deposit is dated before this start date' });
    }
  });
}

export function makeInvestmentEntryFormSchema(
  today: ISODate,
  ctx: { startDate: ISODate | null; currentValue: number },
) {
  return z.object({
    kind: z.enum(['Deposit', 'Withdrawal']),
    date: dateInputSchema().refine((date) => !isValidISO(date) || date <= today, 'Date cannot be in the future')
      .refine((date) => !isValidISO(date) || ctx.startDate === null || date >= ctx.startDate, 'Date is before the plan started'),
    amount: moneyInputSchema({ minimum: 0.01, maximum: 100_000_000, maximumMessage: 'Amount is too large' }),
    price: z.union([
      z.literal(''),
      moneyInputSchema({ minimum: 0.01, maximum: Number.MAX_SAFE_INTEGER }),
    ]).default('').transform((value) => value === '' ? undefined : value),
    note: z.string().trim().max(60, 'Keep the note under 60 characters'),
  }).superRefine((value, context) => {
    if (value.kind === 'Withdrawal' && value.amount > ctx.currentValue) {
      context.addIssue({
        code: 'custom',
        path: ['amount'],
        message: `Exceeds the current value of ${formatINR(ctx.currentValue)}`,
      });
    }
  });
}

export function makeHoldingValuationFormSchema(today: ISODate) {
  return z.object({
    value: moneyInputSchema({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }),
    date: dateInputSchema().refine((date) => !isValidISO(date) || date <= today, 'Date cannot be in the future'),
  });
}

export function makeLiabilityFormSchema(
  today: ISODate,
  ctx: { otherNames: string[]; earliestPaymentDate: ISODate | null },
) {
  const common = {
    name: z.string().trim().min(1, 'Enter a name up to 40 characters').max(40, 'Enter a name up to 40 characters')
      .refine((name) => !ctx.otherNames.some((other) => other.toLocaleLowerCase() === name.toLocaleLowerCase()), 'A liability with this name already exists'),
    type: z.enum(LIABILITY_TYPES),
    customTypeName: customTypeNameFormSchema,
    principal: moneyInputSchema({ minimum: 0.01, maximum: 1_000_000_000, maximumMessage: 'Amount is too large' }),
    ratePct: optionalRate(60, 'Enter a rate between 0 and 60', true),
    startDate: dateInputSchema()
      .refine((date) => !isValidISO(date) || date <= today, 'Date cannot be in the future'),
    emiStartDate: z.string().optional(),
    received: z.boolean().default(false),
  };
  const recurring = z.object({
    ...common,
    kind: z.literal('recurring'),
    ratePct: z.union([
      z.literal('').transform(() => null),
      optionalRate(100, 'Enter a rate between 0 and 100'),
    ]),
    tenureMonths: z.union([
      z.literal('').transform(() => null),
      z.string().trim().refine((value) => /^\d+$/.test(value), 'Enter whole months from 1 to 600')
        .transform(Number).refine((value) => value >= 1 && value <= 600, 'Enter whole months from 1 to 600'),
    ]),
    emi: moneyInputSchema({ minimum: 0.01, maximum: 1_000_000_000, optional: true }),
    emiStartDate: z.union([
      z.literal('').transform(() => undefined),
      dateInputSchema(),
    ]).optional(),
    dueDate: z.string().optional(),
  }).superRefine((value, context) => {
    if (value.type === 'Custom' && !value.customTypeName) {
      context.addIssue({ code: 'custom', path: ['customTypeName'], message: 'Enter a custom type name up to 30 characters' });
    }
    if (ctx.earliestPaymentDate && value.startDate > ctx.earliestPaymentDate) {
      context.addIssue({ code: 'custom', path: ['startDate'], message: 'A payment is dated before this start date' });
    }
    if (value.emiStartDate && !isValidISO(value.emiStartDate)) {
      context.addIssue({ code: 'custom', path: ['emiStartDate'], message: 'Enter a valid EMI start date' });
    } else if (value.emiStartDate && value.emiStartDate < value.startDate) {
      context.addIssue({ code: 'custom', path: ['emiStartDate'], message: 'EMI start date cannot be before the liability start date' });
    }
    const knownCount = [value.ratePct, value.tenureMonths, value.emi]
      .filter((field) => field !== null && field !== undefined).length;
    if (knownCount < 2) {
      context.addIssue({
        code: 'custom',
        path: ['tenureMonths'],
        message: 'Add one more of tenure, interest rate or EMI so we can work out the rest',
      });
    } else {
      try {
        solveLoan({
          principal: value.principal,
          ...(value.ratePct === null ? {} : { ratePct: value.ratePct }),
          ...(value.tenureMonths === null ? {} : { tenureMonths: value.tenureMonths }),
          ...(value.emi === undefined ? {} : { emi: value.emi }),
        });
      } catch (error) {
        if (!(error instanceof Error)) throw error;
        context.addIssue({
          code: 'custom',
          path: value.tenureMonths === null ? ['tenureMonths'] : ['emi'],
          message: error.message,
        });
      }
    }
  }).transform(({ dueDate: _dueDate, ...value }) => {
    const solved = solveLoan({
      principal: value.principal,
      ...(value.ratePct === null ? {} : { ratePct: value.ratePct }),
      ...(value.tenureMonths === null ? {} : { tenureMonths: value.tenureMonths }),
      ...(value.emi === undefined ? {} : { emi: value.emi }),
    });
    if (solved.ratePct === null || solved.tenureMonths === null || solved.emi === null) {
      throw new Error('Add one more of tenure, interest rate or EMI so we can work out the rest');
    }
    return {
      ...value,
      customTypeName: value.type === 'Custom' && value.customTypeName ? value.customTypeName : undefined,
      emiStartDate: value.emiStartDate,
      ratePct: solved.ratePct,
      tenureMonths: solved.tenureMonths,
      emi: solved.emi,
    };
  });
  const oneTime = z.object({
    ...common,
    kind: z.literal('one-time'),
    tenureMonths: z.string().optional(),
    emi: z.string().optional(),
    dueDate: z.string().trim(),
  }).superRefine((value, context) => {
    if (value.type === 'Custom' && !value.customTypeName) {
      context.addIssue({ code: 'custom', path: ['customTypeName'], message: 'Enter a custom type name up to 30 characters' });
    }
    if (ctx.earliestPaymentDate && value.startDate > ctx.earliestPaymentDate) {
      context.addIssue({ code: 'custom', path: ['startDate'], message: 'A payment is dated before this start date' });
    }
    if (value.dueDate) {
      if (!isValidISO(value.dueDate)) {
        context.addIssue({ code: 'custom', path: ['dueDate'], message: 'Enter a valid date' });
      } else if (value.dueDate < value.startDate) {
        context.addIssue({ code: 'custom', path: ['dueDate'], message: 'Due date cannot be before the liability started' });
      }
    }
  }).transform(({ tenureMonths: _tenureMonths, emi: _emi, emiStartDate: _emiStartDate, dueDate, customTypeName, ...value }) => ({
    ...value,
    ...(value.type === 'Custom' && customTypeName ? { customTypeName } : {}),
    dueDate: dueDate || null,
  }));
  return z.discriminatedUnion('kind', [recurring, oneTime]);
}

export function makeGoalFormSchema(
  today: ISODate,
  ctx: { otherNames: string[]; locked: boolean; existingYear?: number; minTarget?: number },
) {
  const yearMessage = 'Enter a year between 1900 and 2100';
  return z.object({
    name: z.string().transform((name) => name.trim())
      .refine((name) => ctx.locked || (name.length >= 1 && name.length <= 40), 'Enter a name up to 40 characters')
      .refine((name) => ctx.locked || !ctx.otherNames.some((other) => other.toLocaleLowerCase() === name.toLocaleLowerCase()), 'A goal with this name already exists'),
    target: moneyInputSchema({ minimum: 0.01, maximum: 10_000_000_000, maximumMessage: 'Amount is too large' }),
    saved: ctx.locked
      ? z.string().transform(() => 0)
      : moneyInputSchema({ minimum: 0, maximum: 10_000_000_000, maximumMessage: "Saved can't exceed the target" }),
    links: z.array(z.object({
      instrumentId: idSchema,
    })).default([]),
    year: z.string().trim().refine((value) => /^\d+$/.test(value), yearMessage)
        .transform(Number).refine((value) => value >= 1900 && value <= 2100, yearMessage),
  }).superRefine((value, context) => {
    if (!ctx.locked && value.saved > value.target) {
      context.addIssue({ code: 'custom', path: ['saved'], message: "Saved can't exceed the target" });
    }
    const minTarget = ctx.minTarget;
    if (ctx.locked && minTarget !== undefined && minTarget > 0 && value.target < minTarget) {
      context.addIssue({
        code: 'custom',
        path: ['target'],
        message: `Emergency fund target must be at least 3 months of cover (${formatINR(minTarget)})`,
      });
    }
  });
}

export function makeEmergencyFundTargetFormSchema(minimumTarget: number) {
  return z.object({
    target: moneyInputSchema({
      minimum: 0.01,
      maximum: 10_000_000_000,
      maximumMessage: 'Amount is too large',
    }),
  }).superRefine(({ target }, context) => {
    if (minimumTarget > 0 && target < minimumTarget) {
      context.addIssue({
        code: 'custom',
        path: ['target'],
        message: `The emergency fund target must be at least 3 months of cover (${formatINR(minimumTarget)})`,
      });
    }
  });
}

export function makeHoldingFormSchema(ctx: { otherNames: string[]; entriesExist?: boolean; today?: ISODate }) {
  return z.object({
    name: z.string().trim().min(1, 'Enter a name up to 40 characters').max(40, 'Enter a name up to 40 characters')
      .refine((name) => !ctx.otherNames.some((other) => other.toLocaleLowerCase() === name.toLocaleLowerCase()), 'A holding with this name already exists'),
    type: holdingTypeFormSchema,
    customTypeName: customTypeNameFormSchema,
    invested: moneyInputSchema({ minimum: 0, maximum: 10_000_000_000, optional: true }),
    value: moneyInputSchema({ minimum: 0, maximum: 10_000_000_000, optional: true }),
    valuationMethod: valuationMethodFormSchema.default('manual'),
    ratePct: z.union([z.literal(''), optionalRate(100, 'Enter a rate between 0 and 100')])
      .default('').transform((value) => value === '' ? undefined : value),
    compounding: compoundingFormSchema.default('yearly'),
    maturityDate: z.string().trim().default('').transform((value) => value || undefined),
    unitCount: z.union([
      z.literal(''),
      z.string().trim()
        .refine((v) => /^\d+(\.\d{1,6})?$/.test(v), 'Enter a valid unit count')
        .transform(Number)
        .refine((v) => v >= 0 && v <= 10_000_000_000, 'Unit count is out of range'),
    ]).default('').transform((val) => val === '' ? undefined : val),
    latestPrice: z.union([
      z.literal(''),
      moneyInputSchema({ minimum: 0.0001, maximum: 10_000_000_000 }),
    ]).default('').transform((val) => val === '' ? undefined : val),
    priceAsOf: z.string().trim().default('').transform((val) => val || undefined),
  }).superRefine((value, context) => {
    if (value.type === 'Custom' && !value.customTypeName) {
      context.addIssue({ code: 'custom', path: ['customTypeName'], message: 'Enter a custom type name up to 30 characters' });
    }
    if (ctx.entriesExist && !holdingCapabilities(value.type).entries) {
      context.addIssue({
        code: 'custom',
        path: ['type'],
        message: 'Remove the existing entries before changing this holding to Fixed deposit.',
      });
    }
    if (value.maturityDate && !isValidISO(value.maturityDate)) {
      context.addIssue({ code: 'custom', path: ['maturityDate'], message: 'Enter a valid maturity date' });
    }
    if (value.valuationMethod === 'accrual' && value.ratePct === undefined) {
      context.addIssue({ code: 'custom', path: ['ratePct'], message: 'Enter an annual rate for accrual valuation' });
    }
    if (value.valuationMethod === 'manual' && value.value === undefined) {
      context.addIssue({ code: 'custom', path: ['value'], message: 'Enter a value' });
    }
    if (value.valuationMethod === 'unitsPrice') {
      if (value.latestPrice === undefined) {
        context.addIssue({ code: 'custom', path: ['latestPrice'], message: 'Enter unit price' });
      }
      if (value.unitCount === undefined && value.invested === undefined) {
        context.addIssue({ code: 'custom', path: ['unitCount'], message: 'Enter units purchased or purchase amount' });
      }
    }
  }).transform(({ customTypeName, value, invested, valuationMethod, ratePct, compounding, maturityDate, unitCount, latestPrice, priceAsOf, ...rest }) => {
    let resolvedValue = value;
    let resolvedInvested = invested;
    let resolvedUnitCount = unitCount;

    if (valuationMethod === 'unitsPrice') {
      if (latestPrice !== undefined) {
        if (resolvedUnitCount !== undefined && (resolvedInvested === undefined || resolvedInvested === 0)) {
          resolvedInvested = Math.round(resolvedUnitCount * latestPrice * 100) / 100;
        } else if (resolvedInvested !== undefined && resolvedUnitCount === undefined && latestPrice > 0) {
          resolvedUnitCount = Math.round((resolvedInvested / latestPrice) * 1000000) / 1000000;
        }
        if (resolvedValue === undefined && resolvedUnitCount !== undefined) {
          resolvedValue = Math.round(resolvedUnitCount * latestPrice * 100) / 100;
        }
      }
    } else if (valuationMethod === 'balance' || valuationMethod === 'accrual') {
      if (resolvedValue === undefined) {
        resolvedValue = resolvedInvested;
      }
    }

    return {
      ...rest,
      invested: resolvedInvested ?? 0,
      value: resolvedValue ?? resolvedInvested ?? 0,
      valuationMethod,
      ratePct,
      compounding,
      maturityDate,
      unitCount: resolvedUnitCount,
      latestPrice,
      priceAsOf: latestPrice !== undefined ? (priceAsOf || ctx.today) : undefined,
      ...(rest.type === 'Custom' && customTypeName ? { customTypeName } : {}),
    };
  });
}

export function makeLiabilityPaymentFormSchema(
  today: ISODate,
  ctx: { startDate: ISODate; outstandingExcludingThis: number; oneTime?: boolean },
) {
  return z.object({
    date: dateInputSchema().refine((date) => !isValidISO(date) || date <= today, 'Date cannot be in the future')
      .refine((date) => !isValidISO(date) || date >= ctx.startDate, 'Date is before the liability started'),
    amount: moneyInputSchema({ minimum: 0.01, maximum: Number.MAX_SAFE_INTEGER }),
    kind: ctx.oneTime ? z.literal('Payment') : z.enum(['EMI', 'Prepayment']),
    note: z.string().trim().max(60, 'Keep the note under 60 characters'),
  }).superRefine((value, context) => {
    if (ctx.outstandingExcludingThis < 1) {
      context.addIssue({ code: 'custom', path: ['amount'], message: 'This liability is already cleared' });
    } else if (value.amount > Math.ceil(ctx.outstandingExcludingThis)) {
      context.addIssue({
        code: 'custom',
        path: ['amount'],
        message: `Exceeds the outstanding balance of ${formatINR(ctx.outstandingExcludingThis)}`,
      });
    }
  });
}

export function makeLiabilityClosureFormSchema(today: ISODate, firstPaymentDate: ISODate) {
  return z.object({
    date: dateInputSchema()
      .refine((date) => !isValidISO(date) || date <= today, 'Date cannot be in the future')
      .refine((date) => !isValidISO(date) || date >= firstPaymentDate, 'Date cannot be before the first payment'),
    amountPaid: moneyInputSchema({ minimum: 0.01, maximum: 100_000_000_000 }),
    note: z.string().trim().max(200, 'Keep the note under 200 characters'),
  });
}

export function makeLiabilityClosureNoteSchema() {
  return z.object({
    note: z.string().trim().max(200, 'Keep the note under 200 characters'),
  });
}

export type PlanFormInput = z.input<ReturnType<typeof makePlanFormSchema>>;
export type PlanFormOutput = z.output<ReturnType<typeof makePlanFormSchema>>;
export type InvestmentEntryFormInput = z.input<ReturnType<typeof makeInvestmentEntryFormSchema>>;
export type InvestmentEntryFormOutput = z.output<ReturnType<typeof makeInvestmentEntryFormSchema>>;
export type LiabilityFormInput = z.input<ReturnType<typeof makeLiabilityFormSchema>>;
export type LiabilityFormOutput = z.output<ReturnType<typeof makeLiabilityFormSchema>>;
export type LiabilityPaymentFormInput = z.input<ReturnType<typeof makeLiabilityPaymentFormSchema>>;
export type LiabilityPaymentFormOutput = z.output<ReturnType<typeof makeLiabilityPaymentFormSchema>>;
export type LiabilityClosureFormInput = z.input<ReturnType<typeof makeLiabilityClosureFormSchema>>;
export type LiabilityClosureFormOutput = z.output<ReturnType<typeof makeLiabilityClosureFormSchema>>;
export type LiabilityClosureNoteFormInput = z.input<ReturnType<typeof makeLiabilityClosureNoteSchema>>;
export type LiabilityClosureNoteFormOutput = z.output<ReturnType<typeof makeLiabilityClosureNoteSchema>>;
export type GoalFormInput = z.input<ReturnType<typeof makeGoalFormSchema>>;
export type GoalFormOutput = z.output<ReturnType<typeof makeGoalFormSchema>>;
export type HoldingFormInput = z.input<ReturnType<typeof makeHoldingFormSchema>>;
export type HoldingFormOutput = z.output<ReturnType<typeof makeHoldingFormSchema>>;

function profileFields() {
  return {
    name: z.string().trim().min(1, 'Enter your name').max(40, 'Keep your name under 40 characters'),
    monthlySalary: z.union([
      z.literal('').transform(() => null),
      moneyInputSchema({
        minimum: 0.01,
        maximum: 1_000_000_000,
        minimumMessage: 'Monthly income must be greater than zero',
        maximumMessage: 'Monthly income must be 1,000,000,000 or less',
      }),
    ]).optional().transform((salary) => salary ?? null),
  };
}

export function makeOnboardingFormSchema() {
  return z.object(profileFields()).pick({ name: true });
}

export function makeProfileFormSchema() {
  return z.object(profileFields());
}

export type ProfileFormInput = z.input<ReturnType<typeof makeProfileFormSchema>>;
export type ProfileFormOutput = z.output<ReturnType<typeof makeProfileFormSchema>>;
