import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { useState } from 'react';

import { Dropdown, type DropdownOption } from '../src/components/Dropdown';
import { ApplyScopeDialog } from '../src/components/ApplyScopeDialog';
import { FormErrorBanner } from '../src/components/form/FormErrorBanner';
import { FieldTitle } from '../src/components/form/FieldTitle';
import { FormScreen } from '../src/components/form/FormScreen';
import { IntegerField } from '../src/components/form/IntegerField';
import { MoneyField } from '../src/components/form/MoneyField';
import { TextField } from '../src/components/form/TextField';
import { AppText, Button, EmptyState } from '../src/components/ui';
import { useAppStore } from '../src/data/store';
import { useUIStore } from '../src/data/uiStore';
import { useAppActions } from '../src/data/useAppData';
import { useSort } from '../src/data/useSort';
import { effectiveMonthBudget } from '../src/domain/budget';
import { EARNED_INCOME_CATEGORIES } from '../src/domain/types';
import { todayISO } from '../src/lib/clock';
import { formatMonth } from '../src/lib/format';
import {
  BUDGET_RECURRENCE_INTERVAL_OPTIONS,
  BUDGET_RECURRENCE_OPTIONS,
  budgetStartMonths,
} from '../src/lib/budgetRecurrenceOptions';
import { SORT_OPTIONS } from '../src/lib/sorting';
import { typography } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';

import { closeRouteSafely } from '../src/lib/routeParams';

const budgetIncomeFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter an income name.').max(40, 'Keep the name under 40 characters.'),
  amount: z.string().trim().regex(/^\d+(?:\.\d{1,2})?$/, 'Enter a valid income amount.')
    .transform(Number).pipe(z.number().positive().max(1_000_000_000)),
  day: z.string(),
  category: z.string().refine(
    (category) => category === '__custom-income-category__'
      || EARNED_INCOME_CATEGORIES.some((known) => known === category),
    'Choose an income category.',
  ),
  customCategory: z.string().trim().max(60, 'Keep the category under 60 characters').optional(),
  scope: z.enum(['month', 'following']),
  frequency: z.enum(['monthly', 'quarterly', 'half-yearly', 'yearly', 'once', 'custom']),
  firstDueMonth: z.string(),
  intervalUnit: z.enum(['days', 'weeks', 'months', 'years']),
  intervalCount: z.string(),
}).superRefine((values, context) => {
  if (values.category === '__custom-income-category__' && !values.customCategory) {
    context.addIssue({ code: 'custom', path: ['customCategory'], message: 'Enter an income category.' });
  }
  if (values.day !== '' && (!/^\d+$/.test(values.day) || Number(values.day) < 1 || Number(values.day) > 31)) {
    context.addIssue({ code: 'custom', path: ['day'], message: 'Enter a day from 1 to 31.' });
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(values.firstDueMonth)) {
    context.addIssue({ code: 'custom', path: ['firstDueMonth'], message: 'Enter a first due month as YYYY-MM.' });
  }
  if (values.frequency === 'custom') {
    if (!/^\d+$/.test(values.intervalCount)
      || Number(values.intervalCount) < 1 || Number(values.intervalCount) > 9999) {
      context.addIssue({
        code: 'custom',
        path: ['intervalCount'],
        message: 'Enter an interval count from 1 to 9,999.',
      });
    }
    if (values.day === '') {
      context.addIssue({ code: 'custom', path: ['day'], message: 'Choose a due day for custom recurrence.' });
    }
  }
});

type BudgetIncomeFormInput = z.input<typeof budgetIncomeFormSchema>;

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function isMonthKey(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

const incomeCategoryOptions: readonly DropdownOption[] = [
  ...EARNED_INCOME_CATEGORIES.map((category) => ({ value: category, title: category })),
  { value: '__custom-income-category__', title: 'Custom' },
];

export { ScreenErrorBoundary as ErrorBoundary } from '../src/components/ScreenErrorBoundary';

export default function BudgetIncomeFormScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    month?: string;
    incomeId?: string;
    name?: string;
    category?: string;
    amount?: string;
    day?: string;
    scope?: string;
  }>();
  const monthParam = firstParam(params.month);
  const month = isMonthKey(monthParam) ? monthParam : todayISO().slice(0, 7);
  const incomeId = firstParam(params.incomeId);
  const editing = incomeId !== '';
  const data = useAppStore((state) => state.data);
  const lastError = useAppStore((state) => state.lastError);
  const actions = useAppActions();
  const setActionToast = useUIStore((state) => state.setActionToast);
  const budgetSorting = useSort('budgetSpending');
  const today = todayISO();
  const income = editing
    ? effectiveMonthBudget(data, month, today).budget?.incomes.find((item) => item.id === incomeId)
    : undefined;
  const firstDueMonths = budgetStartMonths(month, income?.firstDueMonth);
  const requestedCategory = firstParam(params.category);
  const initialCategory = EARNED_INCOME_CATEGORIES.find((category) => category === requestedCategory);
  const customIncomeCategory = income && !EARNED_INCOME_CATEGORIES.some((category) => category === income.category)
    ? income.category
    : '';
  const requestedScope = firstParam(params.scope);
  const {
    control,
    handleSubmit,
    formState: { dirtyFields, errors, isDirty, isSubmitting, submitCount },
  } = useForm<BudgetIncomeFormInput, undefined, z.output<typeof budgetIncomeFormSchema>>({
    resolver: zodResolver(budgetIncomeFormSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      name: income?.name ?? firstParam(params.name),
      amount: income ? String(income.amount) : firstParam(params.amount),
      day: income?.day !== undefined
        ? String(income.day)
        : firstParam(params.day),
      category: income && customIncomeCategory ? '__custom-income-category__' : income?.category ?? initialCategory ?? 'Salary',
      customCategory: customIncomeCategory,
      scope: requestedScope === 'month' ? 'month' : 'following',
      frequency: income?.frequency ?? 'monthly',
      firstDueMonth: income?.firstDueMonth ?? month,
      intervalUnit: income?.customInterval?.unit ?? 'months',
      intervalCount: income?.customInterval ? String(income.customInterval.count) : '1',
    },
  });
  const frequency = useWatch({ control, name: 'frequency' });
  const category = useWatch({ control, name: 'category' });
  const [scopeDialogOpen, setScopeDialogOpen] = useState(false);
  const [deleteScopeDialogOpen, setDeleteScopeDialogOpen] = useState(false);
  const [pendingValues, setPendingValues] = useState<z.output<typeof budgetIncomeFormSchema> | null>(null);

  if (editing && !income) {
    return (
      <FormScreen title="Edit income" onClose={() => closeRouteSafely('/(tabs)/budget')} isDirty={false} footer={null}>
        <EmptyState title="Budget income not found" />
      </FormScreen>
    );
  }

  const remove = async () => {
    if (!income) return;
    if (income.frequency === 'once') {
      applyDelete('following');
      return;
    }
    setDeleteScopeDialogOpen(true);
  };

  const applyDelete = (selectedScope: 'month' | 'following') => {
    if (!income) return;
    setDeleteScopeDialogOpen(false);
    const previousPlan = data.budgetPlan;
    const previousMonth = data.monthBudgets?.find((row) => row.month === month) ?? null;
    actions.removeBudgetItem(month, {
      kind: 'income',
      incomeId: income.id,
      category: income.category,
    }, selectedScope, today);
    if (useAppStore.getState().lastError) return;
    setActionToast({
      message: `${income.name} deleted`,
      actionLabel: 'Undo',
      onAction: () => actions.restoreBudgetPlanAndMonth(previousPlan, month, previousMonth),
    });
    router.back();
  };

  const save = handleSubmit((values) => {
    if (values.frequency === 'once' || !income) {
      applySave('following', values);
      return;
    }
    setPendingValues(values);
    setScopeDialogOpen(true);
  });

  const applySave = (
    selectedScope: 'month' | 'following',
    submittedValues?: z.output<typeof budgetIncomeFormSchema>,
  ) => {
    setScopeDialogOpen(false);
    const values = submittedValues ?? pendingValues;
    if (!values) return;
    const previousPlan = data.budgetPlan;
    const previousMonth = data.monthBudgets?.find((row) => row.month === month) ?? null;
    const updatedValues = {
      name: values.name,
      amount: values.amount,
      category: values.category === '__custom-income-category__'
        ? values.customCategory?.trim() ?? ''
        : values.category,
      ...(values.day === '' ? {} : { day: Number(values.day) }),
      frequency: values.frequency,
      ...(values.frequency !== 'monthly'
        || !income
        || income.firstDueMonth !== undefined
        || dirtyFields.firstDueMonth === true
        ? { firstDueMonth: values.firstDueMonth }
        : {}),
      ...(values.frequency === 'custom'
        ? {
          customInterval: {
            unit: values.intervalUnit,
            count: Number(values.intervalCount),
          },
        }
        : {}),
    };
    if (income) {
      actions.editBudgetIncome(month, income.id, updatedValues, selectedScope, today);
    } else {
      actions.addBudgetIncome(month, updatedValues, selectedScope, today);
    }
    if (useAppStore.getState().lastError) return;
    setActionToast({
      message: income ? `${values.name} updated` : `${values.name} added`,
      actionLabel: 'Undo',
      onAction: () => actions.restoreBudgetPlanAndMonth(previousPlan, month, previousMonth),
    });
    router.back();
  };
  const errorCount = Object.keys(errors).length;

  return (
    <>
    <FormScreen
      title={income ? 'Edit income' : 'Add income'}
      onClose={() => router.back()}
      isDirty={isDirty}
      showDiscardAction={!editing}
      headerAction={income ? { label: 'Delete income', onPress: () => { void remove(); } } : undefined}
      footer={
        <Button
          label="Save"
          icon="save"
          variant="primary"
          disabled={isSubmitting || (submitCount > 0 && errorCount > 0)}
          onPress={() => { void save(); }}
        />
      }>
      <FormErrorBanner message={lastError} />
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <FieldTitle title="Name">
            <TextField
              label="Name"
              accessibilityLabel="Income name"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              maxLength={40}
              error={errors.name?.message}
            />
          </FieldTitle>
        )}
      />
      <Controller
        control={control}
        name="amount"
        render={({ field }) => (
          <FieldTitle title="Amount">
            <MoneyField
              label="Amount"
              accessibilityLabel="Income amount"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.amount?.message}
            />
          </FieldTitle>
        )}
      />
      <Controller
        control={control}
        name="day"
        render={({ field }) => (
          <FieldTitle title="Day">
            <IntegerField
              label="Day"
              accessibilityLabel="Income day"
              icon="calendar-outline"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.day?.message}
            />
          </FieldTitle>
        )}
      />
      <Controller
        control={control}
        name="category"
        render={({ field }) => (
          <Dropdown
            label="Category"
            accessibilityLabel="Income category"
            value={field.value}
            options={incomeCategoryOptions}
            sortOptions={SORT_OPTIONS.budgetSpending}
            sortSpec={budgetSorting.spec}
            onSortChange={budgetSorting.setSpec}
            onChange={field.onChange}
            error={errors.category?.message}
          />
        )}
      />
      {category === '__custom-income-category__' ? (
        <Controller
          control={control}
          name="customCategory"
          render={({ field }) => (
            <FieldTitle title="Custom income category">
              <TextField
                label="Custom income category"
                accessibilityLabel="Custom income category"
                value={field.value ?? ''}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                placeholder="Enter an income category"
                maxLength={60}
                error={errors.customCategory?.message}
              />
            </FieldTitle>
          )}
        />
      ) : null}
      <Controller
        control={control}
        name="frequency"
        render={({ field }) => (
          <Dropdown
            label="Frequency"
            accessibilityLabel="Income frequency"
            value={field.value}
            options={BUDGET_RECURRENCE_OPTIONS}
            onChange={field.onChange}
            error={errors.frequency?.message}
          />
        )}
      />
      {frequency === 'custom' ? (
        <>
          <Controller
            control={control}
            name="intervalCount"
            render={({ field }) => (
              <FieldTitle title="Repeat every">
                <IntegerField
                  label="Repeat interval"
                  accessibilityLabel="Income recurrence interval"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.intervalCount?.message}
                />
              </FieldTitle>
            )}
          />
          <Controller
            control={control}
            name="intervalUnit"
            render={({ field }) => (
              <Dropdown
                label="Interval unit"
                accessibilityLabel="Income recurrence unit"
                value={field.value}
                options={BUDGET_RECURRENCE_INTERVAL_OPTIONS}
                onChange={field.onChange}
              />
            )}
          />
        </>
      ) : null}
      <Controller
        control={control}
        name="firstDueMonth"
        render={({ field }) => (
          <Dropdown
            label="Start month"
            accessibilityLabel="Income start month"
            value={field.value}
            options={firstDueMonths.map((value) => ({ value, title: formatMonth(value) }))}
            onChange={field.onChange}
            error={errors.firstDueMonth?.message}
          />
        )}
      />
      <AppText style={[typography.meta, { color: colors.text3 }]}>
        Earlier months are not offered because past months are frozen.
      </AppText>
      {submitCount > 0 && errorCount > 0 ? (
        <AppText style={[typography.meta, { color: colors.err }]}>
          Fix {errorCount} {errorCount === 1 ? 'field' : 'fields'}
        </AppText>
      ) : null}
    </FormScreen>
    <ApplyScopeDialog visible={scopeDialogOpen} onClose={() => setScopeDialogOpen(false)} onApply={applySave} />
    <ApplyScopeDialog visible={deleteScopeDialogOpen} onClose={() => setDeleteScopeDialogOpen(false)} onApply={applyDelete} />
    </>
  );
}
