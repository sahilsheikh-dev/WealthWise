import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Image, StyleSheet, View } from 'react-native';

import { DateField } from '../src/components/form/DateField';
import { FieldTitle } from '../src/components/form/FieldTitle';
import { FormErrorBanner } from '../src/components/form/FormErrorBanner';
import { FormScreen } from '../src/components/form/FormScreen';
import { MoneyField } from '../src/components/form/MoneyField';
import { ReadOnlyRow } from '../src/components/form/ReadOnlyRow';
import { SegmentedControl } from '../src/components/form/SegmentedControl';
import { SwitchRow } from '../src/components/form/SwitchRow';
import { TextField } from '../src/components/form/TextField';
import { Dropdown, type DropdownOption } from '../src/components/Dropdown';
import { AppText, Button, EmptyState } from '../src/components/ui';
import { useAppStore } from '../src/data/store';
import { useUIStore } from '../src/data/uiStore';
import { useAppActions } from '../src/data/useAppData';
import { isValidISO, monthKey, shiftMonth } from '../src/domain/dates';
import { monthEndDate } from '../src/domain/cashFlow';
import { customBudgetCategories } from '../src/domain/budget';
import { budgetCategoryChoiceSections, budgetItemCategoriesForTransaction } from '../src/domain/budgetCategories';
import { budgetGroupFor } from '../src/domain/budgetGroups';
import { holdingCapabilities } from '../src/domain/holdingCapabilities';
import { listInstruments } from '../src/domain/instruments';
import { describeSource, investCategoryFor, isEntityLedgerSource } from '../src/domain/links';
import { suggestPolicyForTransaction } from '../src/domain/policySuggestions';
import { holdingValue } from '../src/domain/portfolio';
import { financialTypeLabel } from '../src/domain/typeLabels';
import {
  CUSTOM_EXPENSE_CATEGORY_SENTINEL,
  CUSTOM_INCOME_CATEGORY_SENTINEL,
  INVESTMENT_FORM_CATEGORIES,
  makeTransactionFormSchema,
  TRANSACTION_CATEGORIES,
  type TransactionFormInput,
  type TransactionFormOutput,
} from '../src/domain/schemas';
import { transactionCategoryLabel } from '../src/domain/transactions';
import type { Transaction } from '../src/domain/types';
import { formatAmount } from '../src/lib/amountDisplay';
import { todayISO } from '../src/lib/clock';
import { confirmAsync } from '../src/lib/confirm';
import { typography } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';

import { closeRouteSafely } from '../src/lib/routeParams';
import {
  incomeCategoriesForTransaction,
  isReviewableTransactionDraft,
  isTrustedSourcePackage,
  sourceAppLabel,
} from '../src/domain/transactionDetection';
import { removeTransactionDraft } from '../src/lib/transactionDetectionDrafts';
import { metaStore } from '../src/data/store';
import { DEFAULT_TRANSACTION_DETECTION } from '../src/data/metaStore';
import { useState } from 'react';

const typeOptions = [
  { label: 'Expense', value: 'expense' },
  { label: 'Income', value: 'income' },
  { label: 'Invest', value: 'invest' },
] as const;
const createInvestmentChoice = '__create-investment__';
const noInvestmentChoice = '__no-investment__';
const customExpenseCategory = CUSTOM_EXPENSE_CATEGORY_SENTINEL;
const customIncomeCategory = CUSTOM_INCOME_CATEGORY_SENTINEL;

export { ScreenErrorBoundary as ErrorBoundary } from '../src/components/ScreenErrorBoundary';

export default function TransactionFormScreen() {
  const params = useLocalSearchParams<{
    id?: string;
    type?: string;
    category?: string;
    amount?: string;
    date?: string;
    note?: string;
    draftId?: string;
    reviewLatest?: string;
    sourcePackage?: string;
    shareImageOnly?: string;
    shareImageUri?: string;
    shareImageError?: string;
    pending?: string;
    sourceKind?: string;
    sourceParentId?: string;
    sourceEntryId?: string;
  }>();
  const { id } = params;
  const transactionId = Array.isArray(id) ? id[0] : id;
  const initialTypeParam = params.type;
  const initialTypeValue = Array.isArray(initialTypeParam) ? initialTypeParam[0] : initialTypeParam;
  const initialType: Transaction['type'] = initialTypeValue === 'income' || initialTypeValue === 'invest'
    ? initialTypeValue
    : 'expense';
  const requestedCategoryParam = Array.isArray(params.category) ? params.category[0] : params.category;
  const requestedAmount = Array.isArray(params.amount) ? params.amount[0] : params.amount;
  const requestedDate = Array.isArray(params.date) ? params.date[0] : params.date;
  const requestedNote = Array.isArray(params.note) ? params.note[0] : params.note;
  const draftIdParam = Array.isArray(params.draftId) ? params.draftId[0] : params.draftId;
  const reviewLatest = (Array.isArray(params.reviewLatest) ? params.reviewLatest[0] : params.reviewLatest) === '1';
  const [hydratedDraftId, setHydratedDraftId] = useState<string | undefined>(draftIdParam);
  const draftId = draftIdParam ?? hydratedDraftId;
  const sourcePackageParam = Array.isArray(params.sourcePackage) ? params.sourcePackage[0] : params.sourcePackage;
  const [hydratedSourcePackage, setHydratedSourcePackage] = useState<string | undefined>(sourcePackageParam);
  const effectiveSourcePackage = sourcePackageParam ?? hydratedSourcePackage;
  const shareImageOnly = (Array.isArray(params.shareImageOnly) ? params.shareImageOnly[0] : params.shareImageOnly) === '1';
  const rawShareImageUri = Array.isArray(params.shareImageUri) ? params.shareImageUri[0] : params.shareImageUri;
  const shareImageUri = rawShareImageUri && /^(?:file|content):\/\//i.test(rawShareImageUri.trim())
    ? rawShareImageUri.trim()
    : undefined;
  const shareImageError = (Array.isArray(params.shareImageError) ? params.shareImageError[0] : params.shareImageError) === '1';
  const [failedImageUri, setFailedImageUri] = useState<string | null>(null);
  const imageLoadFailed = Boolean(shareImageUri && failedImageUri === shareImageUri);
  const pendingParam = Array.isArray(params.pending) ? params.pending[0] : params.pending;
  const pendingMode = pendingParam === '1';
  const sourceKindParam = Array.isArray(params.sourceKind) ? params.sourceKind[0] : params.sourceKind;
  const sourceParentIdParam = Array.isArray(params.sourceParentId) ? params.sourceParentId[0] : params.sourceParentId;
  const sourceEntryIdParam = Array.isArray(params.sourceEntryId) ? params.sourceEntryId[0] : params.sourceEntryId;
  const data = useAppStore((state) => state.data);
  const customCategories = useMemo(() => customBudgetCategories(data), [data]);
  const lastError = useAppStore((state) => state.lastError);
  const actions = useAppActions();
  const setTxMonth = useUIStore((state) => state.setTxMonth);
  const lastCreatedInstrumentId = useUIStore((state) => state.lastCreatedInstrumentId);
  const setLastCreatedInstrumentId = useUIStore((state) => state.setLastCreatedInstrumentId);
  const { colors } = useTheme();
  const today = useMemo(() => todayISO(), []);
  const editing = transactionId !== undefined;
  const transaction = editing ? data.transactions.find((row) => row.id === transactionId) : undefined;
  const linkedSource = transaction?.source ? describeSource(data, transaction.source) : null;
  const linkedInstrument = transaction?.source?.kind === 'holding-entry';
  const instruments = useMemo(() => listInstruments(data, today), [data, today]);
  const legacyCategories = useMemo(() => {
    const categories: readonly string[] = transaction ? TRANSACTION_CATEGORIES[transaction.type] : [];
    if (!transaction || categories.includes(transaction.category)) return {};
    return { [transaction.type]: [transaction.category] };
  }, [transaction]);
  const mode = !editing
    ? 'create'
    : linkedInstrument ? 'edit-linked' : 'edit-unlinked';
  const withdrawable = useMemo(() => {
    const values: Record<string, number> = Object.fromEntries(
      instruments.map((item) => [item.id, item.valueNow]),
    );
    if (transaction?.type === 'income' && transaction.source?.kind === 'holding-entry') {
      const holding = data.holdings.find((item) => item.id === transaction.source?.parentId);
      if (holding) {
        values[holding.id] = holdingValue({
          ...holding,
          logs: holding.logs.filter((entry) => entry.id !== transaction.source?.entryId),
        }, today);
      }
    }
    return values;
  }, [data.holdings, instruments, today, transaction]);
  const schema = useMemo(
    () => makeTransactionFormSchema(today, legacyCategories, {
      instruments,
      withdrawable,
      mode,
      allowUnlinkedInvestment: pendingMode && !editing,
      budgetCategoriesForMonth: (type, date) => type === 'income'
        ? incomeCategoriesForTransaction(data, date.slice(0, 7), today)
        : budgetItemCategoriesForTransaction(data, date.slice(0, 7), today, type),
    }),
    [data, editing, instruments, legacyCategories, mode, pendingMode, today, withdrawable],
  );
  const submitting = useRef(false);
  const {
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isDirty, isSubmitting, submitCount },
  } = useForm<TransactionFormInput, undefined, TransactionFormOutput>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: transaction ? {
      amount: String(transaction.amount),
      date: transaction.date,
      note: transaction.note,
      type: transaction.type,
      category: transaction.category,
      customCategory: '',
      instrumentId: transaction.source?.kind === 'holding-entry' ? transaction.source.parentId : undefined,
      linkToPolicy: false,
    } : {
      amount: requestedAmount ?? '',
      date: requestedDate ?? today,
      note: requestedNote ?? '',
      type: initialType,
      category: (() => {
        if (initialType === 'invest') return '';
        if (requestedCategoryParam) {
          if (initialType === 'income') {
            const initialDate = requestedDate && isValidISO(requestedDate) ? requestedDate : today;
            const categories = incomeCategoriesForTransaction(data, monthKey(initialDate), today);
            return categories.some((category) => category === requestedCategoryParam) ? requestedCategoryParam : '';
          }
          return requestedCategoryParam;
        }
        return '';
      })(),
      customCategory: '',
      instrumentId: undefined,
      linkToPolicy: false,
    },
  });
  const selectedType = useWatch({ control, name: 'type' });
  const selectedCategory = useWatch({ control, name: 'category' });
  const selectedCustomCategory = useWatch({ control, name: 'customCategory' }) ?? '';
  const selectedInstrumentId = useWatch({ control, name: 'instrumentId' });
  const selectedDate = useWatch({ control, name: 'date' }) ?? today;
  const selectedAmount = useWatch({ control, name: 'amount' }) ?? '';
  const selectedNote = useWatch({ control, name: 'note' }) ?? '';
  const suggestionTransaction: Transaction = {
    id: transaction?.id ?? 'policy-premium-draft',
    type: selectedType ?? 'expense',
    amount: Number(selectedAmount) || 0,
    category: selectedCategory ?? '',
    date: selectedDate,
    note: selectedNote,
    ...(transaction?.source ? { source: transaction.source } : {}),
  };
  const suggestedPolicy = suggestPolicyForTransaction(data, suggestionTransaction);
  const showPolicyLink = !transactionId && suggestedPolicy !== null;

  useEffect(() => {
    setValue('linkToPolicy', showPolicyLink, { shouldDirty: false });
  }, [setValue, showPolicyLink, suggestedPolicy?.id]);

  useEffect(() => {
    if (!lastCreatedInstrumentId) return;
    setValue('instrumentId', lastCreatedInstrumentId, { shouldDirty: true, shouldValidate: true });
    if (getValues('type') === 'invest') {
      const selected = instruments.find((item) => item.id === lastCreatedInstrumentId);
      if (selected) setValue('category', investCategoryFor(selected.type), { shouldDirty: true });
    }
    setLastCreatedInstrumentId(null);
  }, [getValues, instruments, lastCreatedInstrumentId, setLastCreatedInstrumentId, setValue]);

  const selectedInstrument = instruments.find((item) => item.id === selectedInstrumentId);
  const isWithdrawalForm = selectedType === 'income' && selectedCategory === 'Withdrawal';
  const linkedEditable = linkedInstrument && transaction?.source !== undefined;
  const isBudgetLinked = transaction?.source?.kind === 'budget-income' || transaction?.source?.kind === 'budget-item';
  const canEditOrDelete = !transaction?.source || linkedEditable || isBudgetLinked;
  const selectedMonth = isValidISO(selectedDate) ? monthKey(selectedDate) : monthKey(today);
  const dynamicIncomeCategories = useMemo(
    () => incomeCategoriesForTransaction(data, selectedMonth, today),
    [data, selectedMonth, today],
  );
  const standardCategories = selectedType === 'invest'
    ? INVESTMENT_FORM_CATEGORIES
    : selectedType === 'income'
      ? dynamicIncomeCategories
      : TRANSACTION_CATEGORIES[selectedType];
  const choices = [
    ...standardCategories,
    ...(transaction?.type === selectedType && !(standardCategories as readonly string[]).includes(transaction.category)
      ? [transaction.category]
      : []),
  ];
  const depositInstruments = instruments.filter((item) =>
    holdingCapabilities(item.type).entries ||
    (transaction?.source?.kind === 'holding-entry' && transaction.source.parentId === item.id && transaction.type === 'invest'),
  );
  const instrumentChoices = [
    ...depositInstruments.map((item) => item.id),
    ...(!editing || (transaction?.type === 'invest' && !transaction.source) ? [createInvestmentChoice] : []),
    ...(pendingMode || (transaction?.type === 'invest' && !transaction.source) ? [noInvestmentChoice] : []),
  ];
  const instrumentLabels = Object.fromEntries([
    ...depositInstruments.map((item) => [item.id, `${item.name} (${financialTypeLabel(item.type, item.customTypeName)})`]),
    [createInvestmentChoice, '+ Create new investment'],
    [noInvestmentChoice, 'Not linked'],
  ]);
  const withdrawalChoices = instruments.filter((item) => (withdrawable[item.id] ?? 0) > 0).map((item) => item.id);
  const withdrawalLabels = Object.fromEntries(instruments.map((item) => [
    item.id,
    `${item.name} · ${formatAmount(withdrawable[item.id] ?? item.valueNow, 'exact', 1)}`,
  ]));
  const derivedCategory = selectedInstrument
    ? investCategoryFor(selectedInstrument.type)
    : transaction?.category ?? '';
  const categorySections = useMemo(
    () => selectedType === 'income'
      ? []
      : budgetCategoryChoiceSections(data, selectedMonth, today, selectedType, undefined, {
        limitExpenseToCreatedOrApplicable: selectedType === 'expense',
        existingCategory: (transaction?.type === 'expense' ? transaction.category : undefined)
          ?? (requestedCategoryParam && requestedCategoryParam !== customExpenseCategory ? requestedCategoryParam : undefined),
      }),
    [data, requestedCategoryParam, selectedMonth, selectedType, today, transaction],
  );
  const categoryOptions: DropdownOption[] = categorySections.flatMap((section) =>
    section.categories.map((choice) => ({
      value: choice.category,
      title: transactionCategoryLabel(choice.category, selectedType ?? 'expense', customCategories),
      group: section.name,
    })),
  );
  if (selectedType === 'expense' && !categoryOptions.some((option) => option.value === customExpenseCategory)) {
    categoryOptions.push({ value: customExpenseCategory, title: 'Custom' });
  }
  if (selectedType !== 'expense') {
    for (const category of choices) {
      if (!categoryOptions.some((option) => option.value === category)) {
        categoryOptions.push({
          value: category,
          title: transactionCategoryLabel(category, selectedType ?? 'expense', customCategories),
          group: 'Other',
        });
      }
    }
  } else {
    const extraCategory = (transaction?.type === 'expense' ? transaction.category : undefined)
      ?? (requestedCategoryParam && requestedCategoryParam !== customExpenseCategory ? requestedCategoryParam : undefined);
    if (extraCategory && !categoryOptions.some((option) => option.value === extraCategory)) {
      categoryOptions.push({
        value: extraCategory,
        title: transactionCategoryLabel(extraCategory, 'expense', customCategories),
        group: budgetGroupFor(extraCategory)?.name ?? 'Other',
      });
    }
  }
  const selectedBudgetSection = categorySections.find((section) =>
    section.categories.some((choice) => choice.category === selectedCategory),
  )?.name;

  const save = async (values: TransactionFormOutput) => {
    const { instrumentId, linkToPolicy: shouldLinkPolicy, ...transactionValues } = values;
    const input: Omit<Transaction, 'id'> = {
      ...transactionValues,
      ...(!editing && pendingMode
        && (sourceKindParam === 'budget-income' || sourceKindParam === 'budget-item')
        && sourceParentIdParam
        && sourceEntryIdParam
        && values.type === initialType
        && values.category === requestedCategoryParam
        ? {
          source: {
            kind: sourceKindParam,
            parentId: sourceParentIdParam,
            entryId: sourceEntryIdParam,
          },
        }
        : {}),
    };
    if (transactionId && linkedEditable) {
      actions.updateLinkedTransaction(transactionId, {
        amount: values.amount,
        date: values.date,
        note: values.note,
        ...(instrumentId ? { instrumentId } : {}),
      });
    } else if (transactionId && transaction?.source && isEntityLedgerSource(transaction.source)) {
      actions.updateTransaction(transactionId, { note: values.note });
    } else if (transactionId && transaction?.type === 'invest' && instrumentId) {
      actions.linkExistingTransaction(transactionId, instrumentId, values.note);
    } else if (transactionId) {
      actions.updateTransaction(transactionId, {
        ...input,
        ...(isBudgetLinked && (values.type !== transaction?.type || values.category !== transaction?.category)
          ? { source: undefined }
          : {}),
      });
    } else if (shouldLinkPolicy && suggestedPolicy) {
      actions.addPolicyPayment(suggestedPolicy.id, {
        date: values.date,
        amount: values.amount,
        note: values.note,
      });
    } else if (instrumentId && (values.type === 'invest' || values.type === 'income' && values.category === 'Withdrawal')) {
      actions.addInstrumentTransaction({
        kind: values.type === 'invest' ? 'deposit' : 'withdrawal',
        instrumentId,
        amount: values.amount,
        date: values.date,
        note: values.note,
      });
    } else {
      actions.addTransaction(input);
    }

    const store = useAppStore.getState();
    if (store.lastError) return;
    const saved = transactionId
      ? store.data.transactions.find((row) => row.id === transactionId)
      : store.data.transactions.at(-1);
    if (!saved) return;
    setTxMonth(monthKey(saved.date));
    if (draftId) {
      await removeTransactionDraft(draftId);
      closeRouteSafely('/(tabs)');
      return;
    }
    router.back();
  };

  const discardDraft = () => {
    if (!draftId) return;
    void confirmAsync({
      title: 'Discard detected draft?',
      message: 'Remove this detected draft without creating a transaction?',
      confirmLabel: 'Discard',
      destructive: true,
    }).then(async (confirmed) => {
      if (!confirmed) return;
      await removeTransactionDraft(draftId);
      closeRouteSafely('/(tabs)');
    });
  };

  const submitFromPress = () => {
    if (submitting.current) return;
    submitting.current = true;
    void handleSubmit(save)()
      .finally(() => { submitting.current = false; });
  };

  const remove = () => {
    if (!transactionId || !transaction) return;
    const linkedName = linkedSource?.label;
    void confirmAsync({
      title: 'Delete transaction',
      message: linkedEditable
        ? `This also removes the entry from ${linkedName ?? 'the investment'}.`
        : "Delete this transaction? This can't be undone.",
      confirmLabel: 'Delete',
      destructive: true,
    }).then((confirmed) => {
      if (!confirmed) return;
      if (linkedEditable) actions.deleteLinkedTransaction(transactionId);
      else actions.deleteTransaction(transactionId);
      if (!useAppStore.getState().lastError) router.back();
    });
  };

  useEffect(() => {
    if ((!draftIdParam && !reviewLatest) || editing || requestedAmount) return;
    let active = true;
    const hydrateFromMeta = (meta: Awaited<ReturnType<typeof metaStore.getMeta>>) => {
      if (!active) return false;
      const pendingDrafts = (meta.transactionDetection ?? DEFAULT_TRANSACTION_DETECTION)
        .pendingDrafts
        .filter(isReviewableTransactionDraft);
      const draft = draftIdParam
        ? pendingDrafts.find((candidate) => candidate.id === draftIdParam)
        : pendingDrafts[0];
      if (!draft) return false;
      setHydratedDraftId(draft.id);
      setValue('type', draft.type, { shouldDirty: false });
      setValue('amount', String(draft.amount), { shouldDirty: false });
      setValue('date', draft.date, { shouldDirty: false });
      setValue('note', draft.suggestedNote, { shouldDirty: false });
      setHydratedSourcePackage(draft.sourcePackage);
      return true;
    };

    const unsubscribe = metaStore.subscribe((meta) => {
      if (hydrateFromMeta(meta)) {
        unsubscribe();
      }
    });
    void metaStore.getMeta().then((meta) => {
      if (hydrateFromMeta(meta)) {
        unsubscribe();
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [draftIdParam, editing, requestedAmount, reviewLatest, setValue]);

  if (editing && !transaction) {
    return (
      <FormScreen title="Transaction" onClose={() => closeRouteSafely('/(tabs)/transactions')} isDirty={false} footer={null}>
        <EmptyState title="Transaction not found" subtitle="It may have been deleted. Return to your transactions to continue." />
      </FormScreen>
    );
  }

  const errorCount = Object.keys(errors).length;
  const disabled = isSubmitting || (submitCount > 0 && errorCount > 0);
  const saveFooterVisible = editing || draftId !== undefined;
  const errorSummaryVisible = submitCount > 0 && errorCount > 0;
  const showInstrumentPicker = !transaction && isWithdrawalForm;
  const effectiveInstrumentChoices = isWithdrawalForm ? withdrawalChoices : instrumentChoices;
  const effectiveInstrumentLabels = isWithdrawalForm ? withdrawalLabels : instrumentLabels;

  return (
    <FormScreen
      title="Transaction"
      onClose={() => (draftId ? closeRouteSafely('/(tabs)') : router.back())}
      isDirty={isDirty}
      showDiscardAction={!editing && !draftId}
      headerAction={transactionId && canEditOrDelete
        ? { label: 'Delete transaction', onPress: remove }
        : draftId && !editing
          ? { label: 'Discard draft', onPress: discardDraft }
          : undefined}
      saveAction={!editing && !draftId
        ? { label: 'Save transaction', disabled, onPress: submitFromPress }
        : undefined}
      footer={saveFooterVisible || errorSummaryVisible ? (
        <View style={styles.footerActions}>
          {errorSummaryVisible ? (
            <View style={styles.errorSummary}>
              <AppText style={[typography.meta, { color: colors.err }]}>
                Fix {errorCount} {errorCount === 1 ? 'field' : 'fields'}
              </AppText>
            </View>
          ) : null}
          {saveFooterVisible ? (
            <Button
              label="Save"
              icon="save"
              variant="primary"
              disabled={disabled}
              accessibilityLabel="Save transaction"
              onPress={submitFromPress}
              style={styles.save}
            />
          ) : null}
        </View>
      ) : null}>
      <>
        <FormErrorBanner message={lastError} />
        {(shareImageUri || shareImageOnly || shareImageError) && !editing ? (
          shareImageUri && !shareImageError && !imageLoadFailed ? (
            <View style={styles.receiptPreviewCard}>
              <AppText style={[typography.label, { color: colors.text2 }]}>Shared receipt image</AppText>
              <Image
                source={{ uri: shareImageUri }}
                style={[styles.receiptPreviewImage, { borderColor: colors.border, backgroundColor: colors.surface }]}
                resizeMode="contain"
                accessibilityLabel="Shared receipt image"
                onError={() => setFailedImageUri(shareImageUri ?? null)}
              />
              <AppText style={[typography.meta, { color: colors.text2 }]}>
                {shareImageOnly
                  ? 'Receipt image loaded locally. Enter the transaction details manually before saving.'
                  : 'Receipt image loaded locally. Review the prefilled details before saving.'}
              </AppText>
            </View>
          ) : (
            <ReadOnlyRow
              label="Shared receipt image"
              value="Could not load the shared receipt image on this device. You can still enter the transaction details manually."
            />
          )
        ) : null}
        {draftId && effectiveSourcePackage ? (
          <ReadOnlyRow
            label="Detected from"
            value={`${sourceAppLabel(effectiveSourcePackage)} (${isTrustedSourcePackage(effectiveSourcePackage) ? 'Trusted' : 'Unverified'})`}
          />
        ) : null}
        {transaction?.source && isEntityLedgerSource(transaction.source) ? (
          <>
            <ReadOnlyRow
              label="Linked transaction"
              value={linkedEditable
                ? 'Type and category are determined by the linked investment entry.'
                : `Linked to ${linkedSource?.label ?? 'another entry'}. Change it from there.`}
            />
            {linkedSource ? (
              <Button
                label={linkedSource.route === '/investment-entries'
                  ? 'Open investment entries'
                  : 'Open liability payments'}
                onPress={() => {
                  if (linkedSource.route === '/investment-entries') {
                    router.push(`/investment-entries?id=${encodeURIComponent(linkedSource.params.id ?? '')}` as Href);
                  } else if (linkedSource.route === '/liability-payments') {
                    router.push({ pathname: '/liability-payments', params: linkedSource.params });
                  }
                }}
              />
            ) : null}
          </>
        ) : null}
        {transaction?.source && !linkedEditable && !isBudgetLinked ? (
          <>
            <ReadOnlyRow label="Type" value={transaction.type} />
            <ReadOnlyRow label="Amount" value={formatAmount(transaction.amount, 'exact', 1)} />
            <ReadOnlyRow label="Category" value={transactionCategoryLabel(linkedEditable ? derivedCategory : transaction.category, transaction.type, customCategories)} />
            <ReadOnlyRow label="Date" value={transaction.date} />
          </>
        ) : (
          <>
            {!transaction?.source ? (
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <SegmentedControl
                    value={field.value}
                    options={typeOptions}
                    error={errors.type?.message}
                    onChange={(type) => {
                      const category = getValues('category');
                      field.onChange(type);
                      if (type !== 'invest') setValue('instrumentId', undefined, { shouldDirty: true, shouldValidate: true });
                      const categories = type === 'invest'
                        ? INVESTMENT_FORM_CATEGORIES
                        : type === 'income'
                          ? incomeCategoriesForTransaction(data, monthKey(getValues('date') || today), today)
                          : TRANSACTION_CATEGORIES[type];
                      if (type === 'invest' || !categories.some((value) => value === category)) {
                        setValue('category', '', { shouldDirty: true, shouldValidate: true });
                      }
                    }}
                  />
                )}
              />
            ) : (
              <>
                <ReadOnlyRow label="Type" value={transaction.type} />
                <ReadOnlyRow label="Category" value={transactionCategoryLabel(transaction.category, transaction.type, customCategories)} />
              </>
            )}
            <Controller
              control={control}
              name="amount"
              render={({ field }) => (
                <FieldTitle title="Amount">
                  <MoneyField value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.amount?.message} />
                </FieldTitle>
              )}
            />
            {!transaction?.source && selectedType === 'invest' ? (
              <>
                <Controller
                  control={control}
                  name="instrumentId"
                  render={({ field }) => (
                    <Dropdown
                      label={transaction ? 'Link to an investment (optional)' : 'Invest in'}
                      accessibilityLabel={transaction ? 'Link to an investment' : 'Invest in'}
                      value={field.value ?? ''}
                      options={effectiveInstrumentChoices.map((id) => ({
                        value: id,
                        title: effectiveInstrumentLabels[id] ?? id,
                      }))}
                      onChange={(id) => {
                        if (id === createInvestmentChoice) {
                          router.push({ pathname: '/investment-form', params: { fromTransaction: '1' } });
                          return;
                        }
                        if (id === noInvestmentChoice) {
                          field.onChange(undefined);
                          return;
                        }
                        field.onChange(id || undefined);
                        const item = instruments.find((instrument) => instrument.id === id);
                        if (item) setValue('category', investCategoryFor(item.type), { shouldDirty: true, shouldValidate: true });
                      }}
                      error={errors.instrumentId?.message}
                    />
                  )}
                />
                <View>
                  <ReadOnlyRow label="Category" value={selectedInstrument ? derivedCategory : selectedCategory || 'Choose an investment'} />
                </View>
              </>
            ) : null}
            {!transaction?.source && selectedType !== 'invest' ? (
              <Controller
                control={control}
                name="category"
                render={({ field }) => (
                  selectedType === 'expense' ? (
                    <>
                      <Dropdown
                        label="Category"
                        accessibilityLabel="Category"
                        value={field.value}
                        options={categoryOptions}
                        onChange={(value) => {
                          field.onChange(value);
                          setValue('customCategory', '', { shouldDirty: true, shouldValidate: true });
                          setValue('instrumentId', undefined, { shouldDirty: true, shouldValidate: true });
                        }}
                        error={errors.category?.message}
                      />
                      {field.value === customExpenseCategory ? (
                        <Controller
                          control={control}
                          name="customCategory"
                          render={({ field: customField }) => (
                            <FieldTitle title="Custom category">
                              <TextField
                                label="Custom category"
                                accessibilityLabel="Custom category"
                                value={customField.value ?? ''}
                                onChangeText={customField.onChange}
                                onBlur={customField.onBlur}
                                placeholder="Enter a category"
                                maxLength={30}
                                error={errors.customCategory?.message}
                              />
                            </FieldTitle>
                          )}
                        />
                      ) : null}
                      <ReadOnlyRow
                        label="Budget section"
                        value={field.value === customExpenseCategory
                          ? selectedCustomCategory.trim() ? 'Custom category' : 'Choose a custom category'
                          : selectedBudgetSection ?? 'Other (not in budget)'}
                      />
                    </>
                  ) : (
                    <>
                      <Dropdown
                        label="Category"
                        accessibilityLabel="Category"
                        value={field.value}
                        options={[
                          ...choices.map((category) => ({
                            value: category,
                            title: transactionCategoryLabel(category, selectedType, customCategories),
                          })),
                          ...(selectedType === 'income' ? [{ value: customIncomeCategory, title: 'Custom' }] : []),
                        ]}
                        onChange={(value) => {
                          field.onChange(value);
                          setValue('customCategory', '', { shouldDirty: true, shouldValidate: true });
                          if (value !== 'Withdrawal') setValue('instrumentId', undefined, { shouldDirty: true, shouldValidate: true });
                        }}
                        error={errors.category?.message}
                      />
                      {selectedType === 'income' && field.value === customIncomeCategory ? (
                        <Controller
                          control={control}
                          name="customCategory"
                          render={({ field: customField }) => (
                            <FieldTitle title="Custom income category">
                              <TextField
                                label="Custom income category"
                                accessibilityLabel="Custom income category"
                                value={customField.value ?? ''}
                                onChangeText={customField.onChange}
                                onBlur={customField.onBlur}
                                placeholder="Enter an income category"
                                maxLength={60}
                                error={errors.customCategory?.message}
                              />
                            </FieldTitle>
                          )}
                        />
                      ) : null}
                    </>
                  )
                )}
              />
            ) : null}
            {showPolicyLink && suggestedPolicy ? (
              <Controller
                control={control}
                name="linkToPolicy"
                render={({ field }) => (
                  <SwitchRow
                    label={`Link to ${suggestedPolicy.name}?`}
                    value={field.value ?? false}
                    onValueChange={field.onChange}
                  />
                )}
              />
            ) : null}
            {showInstrumentPicker || linkedEditable ? (
              <Controller
                control={control}
                name="instrumentId"
                render={({ field }) => (
                  <Dropdown
                    label={isWithdrawalForm ? 'Withdraw from' : transaction ? 'Move to investment' : 'Invest in'}
                    accessibilityLabel={isWithdrawalForm ? 'Withdraw from' : transaction ? 'Move to investment' : 'Invest in'}
                    value={field.value ?? ''}
                    options={effectiveInstrumentChoices.map((id) => ({
                      value: id,
                      title: effectiveInstrumentLabels[id] ?? id,
                    }))}
                    onChange={(value) => {
                      field.onChange(value);
                      const item = instruments.find((candidate) => candidate.id === value);
                      if (selectedType === 'invest' && item) setValue('category', investCategoryFor(item.type), { shouldDirty: true, shouldValidate: true });
                    }}
                    error={errors.instrumentId?.message}
                  />
                )}
              />
            ) : null}
            <Controller
              control={control}
              name="date"
              render={({ field }) => (
                <DateField label="Date" value={field.value} onChange={field.onChange} maximumDate="2100-12-31" error={errors.date?.message} />
              )}
            />
          </>
        )}
        <Controller
          control={control}
          name="note"
          render={({ field }) => (
            <FieldTitle title="Note (optional)">
              <TextField
                label="Note (optional)"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                placeholder="Add a note"
                accessibilityLabel="Transaction note"
                maxLength={61}
                error={errors.note?.message}
              />
            </FieldTitle>
          )}
        />
      </>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  footerActions: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 },
  errorSummary: { flex: 1, alignItems: 'center' },
  save: { flex: 1 },
  receiptPreviewCard: { gap: 8, marginBottom: 12 },
  receiptPreviewImage: { width: '100%', height: 220, borderRadius: 12, borderWidth: 1 },
});
