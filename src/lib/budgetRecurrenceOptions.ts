import { shiftMonth } from '../domain/dates';
import type { BudgetItemFrequency } from '../domain/types';

export const BUDGET_RECURRENCE_OPTIONS: readonly { value: BudgetItemFrequency; title: string }[] = [
  { value: 'monthly', title: 'Monthly' },
  { value: 'quarterly', title: 'Quarterly' },
  { value: 'half-yearly', title: 'Half-yearly' },
  { value: 'yearly', title: 'Yearly' },
  { value: 'once', title: 'Once only' },
  { value: 'custom', title: 'Custom interval' },
];

export const BUDGET_RECURRENCE_INTERVAL_OPTIONS = [
  { value: 'days', title: 'Days' },
  { value: 'weeks', title: 'Weeks' },
  { value: 'months', title: 'Months' },
  { value: 'years', title: 'Years' },
] as const;

export function budgetStartMonths(month: string, savedMonth?: string): string[] {
  const months = Array.from({ length: 25 }, (_, index) => shiftMonth(month, index));
  if (savedMonth && !months.includes(savedMonth)) months.unshift(savedMonth);
  return months;
}
