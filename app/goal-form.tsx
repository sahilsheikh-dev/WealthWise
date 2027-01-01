import { Feather } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { FieldError } from '../src/components/form/FieldError';
import { FormErrorBanner } from '../src/components/form/FormErrorBanner';
import { FieldTitle } from '../src/components/form/FieldTitle';
import { FormScreen } from '../src/components/form/FormScreen';
import { IntegerField } from '../src/components/form/IntegerField';
import { MoneyField } from '../src/components/form/MoneyField';
import { ReadOnlyRow } from '../src/components/form/ReadOnlyRow';
import { TextField } from '../src/components/form/TextField';
import { IconButton } from '../src/components/IconButton';
import { AppText, Button, Card, EmptyState } from '../src/components/ui';
import { useAppStore } from '../src/data/store';
import { useAppActions } from '../src/data/useAppData';
import { emergencyFundBaseline } from '../src/domain/ef';
import { linkableInstruments } from '../src/domain/goalLinks';
import { effectiveEmergencyTarget, emergencyMinimumTarget, goalView } from '../src/domain/goals';
import { makeGoalFormSchema, type GoalFormInput, type GoalFormOutput } from '../src/domain/schemas';
import { formatAmount } from '../src/lib/amountDisplay';
import { todayISO } from '../src/lib/clock';
import { confirmAsync } from '../src/lib/confirm';
import { typography } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';
import { closeRouteSafely, singleParam } from '../src/lib/routeParams';

export { ScreenErrorBoundary as ErrorBoundary } from '../src/components/ScreenErrorBoundary';

function cleanGoalMoney(value: string): string {
  const cleaned = value.replace(/[^\d.]/g, '');
  const [integer = '', ...fractionParts] = cleaned.split('.');
  const fraction = fractionParts.join('').slice(0, 2);
  return fractionParts.length > 0 ? `${integer}.${fraction}` : integer;
}

function groupGoalMoney(value: string): string {
  const numeric = Number(value);
  if (!value || !Number.isFinite(numeric)) return value;
  const [integer = '', fraction] = value.split('.');
  const lastThree = integer.slice(-3);
  const rest = integer.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}` : lastThree;
  return fraction !== undefined ? `${grouped}.${fraction}` : grouped;
}

export default function GoalFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const goalId = singleParam(id);
  const data = useAppStore((state) => state.data);
  const [targetFocused, setTargetFocused] = useState(false);
  const lastError = useAppStore((state) => state.lastError);
  const actions = useAppActions();
  const today = useMemo(() => todayISO(), []);
  const { colors } = useTheme();
  const goal = goalId ? data.goals.find((item) => item.id === goalId) : undefined;
  const expenseBaseline = emergencyFundBaseline(data.transactions, today).amount;
  const minimumTarget = emergencyMinimumTarget(expenseBaseline);
  const effectiveTarget = goal?.auto === 'ef'
    ? effectiveEmergencyTarget(goal, expenseBaseline).target
    : goal?.target;
  const locked = goal?.auto === 'ef';
  const schema = makeGoalFormSchema(today, {
    otherNames: data.goals.filter((item) => item.id !== goalId).map((item) => item.name),
    locked: Boolean(locked),
    existingYear: goal?.year,
    minTarget: minimumTarget,
  });
  const submitting = useRef(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [draftLinks, setDraftLinks] = useState<NonNullable<GoalFormInput['links']>>([]);
  const { control, getValues, handleSubmit, setValue, formState: { errors, isDirty, isSubmitting } } =
    useForm<GoalFormInput, undefined, GoalFormOutput>({
      resolver: zodResolver(schema),
      mode: 'onTouched',
      reValidateMode: 'onChange',
      defaultValues: goal
        ? {
          name: goal.name,
          target: String(effectiveTarget ?? goal.target),
          saved: String(goal.saved),
          year: String(goal.year),
          links: goal.links.map(({ instrumentId }) => ({ instrumentId })),
        }
        : { name: '', target: '', saved: '', year: '', links: [] },
    });
  const goalName = (useWatch({ control, name: 'name' }) ?? '').trim();
  const links = useWatch({ control, name: 'links' }) ?? [];
  const instruments = useMemo(() => linkableInstruments(data, today), [data, today]);
  const openLinkPicker = () => {
    setDraftLinks(links.map((link) => ({ ...link })));
    setPickerVisible(true);
  };
  const saveLinkPicker = () => {
    setValue('links', draftLinks, { shouldDirty: true, shouldValidate: true });
    if (draftLinks.length > 0 && getValues('saved').trim() === '') {
      setValue('saved', '0', { shouldDirty: true, shouldValidate: true });
    }
    setPickerVisible(false);
  };

  const save = (values: GoalFormOutput) => {
    if (submitting.current) return;
    submitting.current = true;
    try {
      if (goal) {
        actions.updateGoal(goal.id, locked
          ? { target: values.target, year: values.year, links: values.links }
          : { name: values.name, target: values.target, saved: values.saved, year: values.year, links: values.links });
      } else {
        actions.addGoal({
          name: values.name,
          target: values.target,
          saved: values.saved,
          year: values.year,
          links: values.links,
        });
      }
      if (!useAppStore.getState().lastError) router.back();
    } finally {
      submitting.current = false;
    }
  };
  const remove = () => {
    if (!goal || locked) return;
    void confirmAsync({
      title: 'Delete goal?', message: `Delete ${goal.name}? This cannot be undone.`,
      confirmLabel: 'Delete', destructive: true,
    }).then((confirmed) => {
      if (!confirmed) return;
      actions.deleteGoal(goal.id);
      if (!useAppStore.getState().lastError) router.back();
    });
  };

  const closeAddForm = async () => {
    if (isDirty) {
      const discard = await confirmAsync({
        title: 'Discard changes?',
        message: 'Your unsaved changes will be lost.',
        confirmLabel: 'Discard',
      });
      if (!discard) return;
    }
    router.back();
  };

  if (goalId && !goal) return (
    <FormScreen title="Goal" onClose={() => closeRouteSafely('/(tabs)/goals')} isDirty={false} footer={null}>
      <EmptyState title="Goal not found" />
    </FormScreen>
  );
  return (
    <FormScreen title="Goal" onClose={() => router.back()} isDirty={isDirty}
      leftAction={!goal ? {
        icon: 'x',
        label: 'Close',
        hint: 'Close form. Unsaved changes will require confirmation.',
        onPress: () => { void closeAddForm(); },
        filled: true,
      } : undefined}
      headerAction={goal && !locked ? { label: 'Delete goal', onPress: remove } : undefined}
      saveAction={!goal ? {
        label: 'Save goal',
        disabled: isSubmitting,
        onPress: () => {
          if (!submitting.current) void handleSubmit(save)();
        },
      } : undefined}
      footer={goal ? (
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Button label="Save" icon="save" variant="primary" style={{flex: 1}} disabled={isSubmitting} onPress={() => {
          if (!submitting.current) void handleSubmit(save)();
        }} />
      </View>
    ) : null}>
      <FormErrorBanner message={lastError} />
      {locked ? (
        <>
          <ReadOnlyRow
            label="Saved amount"
            value={formatAmount(goal ? goalView(goal, { expenseBaseline, data, asOf: today }).saved : 0, 'exact', 1)}
          />
        </>
      ) : (
        <Controller control={control} name="name" render={({ field }) => (
          <FieldTitle title="Name">
            <TextField label="Name" accessibilityLabel="Goal name" maxLength={40} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.name?.message} />
          </FieldTitle>
        )} />
      )}
      <Controller control={control} name="target" render={({ field }) => (
        <FieldTitle title="Target amount">
          <View style={{ gap: 6 }}>
            <View style={styles.moneyField}>
              <View style={[
                styles.moneyWrap,
                { backgroundColor: colors.surface, borderColor: errors.target?.message ? colors.err : colors.border },
              ]}>
                <AppText weight="semibold" style={[styles.moneyCurrency, { color: colors.text3 }]}>₹</AppText>
                <TextInput
                  accessibilityLabel="Goal target"
                  accessibilityHint={errors.target?.message ? `Error: ${errors.target.message}` : undefined}
                  keyboardType="decimal-pad"
                  placeholder="Target amount"
                  placeholderTextColor={colors.text3}
                  value={targetFocused ? field.value : groupGoalMoney(field.value)}
                  onFocus={() => {
                    setTargetFocused(true);
                    field.onChange(cleanGoalMoney(field.value.replaceAll(',', '')));
                  }}
                  onChangeText={(text) => field.onChange(cleanGoalMoney(text))}
                  onBlur={() => {
                    setTargetFocused(false);
                    field.onBlur();
                  }}
                  style={[styles.moneyInput, { color: colors.text1 }]}
                />
              </View>
              <FieldError message={errors.target?.message} />
            </View>
          {locked ? (
            <AppText style={{ color: colors.text3 }}>
              {minimumTarget > 0
                ? `Minimum: ${formatAmount(minimumTarget, 'exact', 1)} (3 months of cover)`
                : 'Add your monthly income to see cover'}
            </AppText>
          ) : null}
          </View>
        </FieldTitle>
      )} />
      {links.length > 0 ? (
        <View style={styles.linkSection}>
          <AppText weight="semibold">Linked assets</AppText>
          <AppText style={{ color: colors.text3 }}>Saved amount follows the linked assets</AppText>
          <AppText style={{ color: colors.text3 }}>Manual holdings are assumed flat in projections.</AppText>
          {links.map((link, index) => {
            const instrument = instruments.find((item) => item.id === link.instrumentId);
            return (
              <View key={link.instrumentId} style={styles.linkRow}>
                <View style={styles.linkName}>
                  <AppText weight="medium">{instrument?.name ?? 'Unavailable asset'}</AppText>
                  {instrument?.typeLabel ? <AppText style={{ color: colors.text3 }}>{instrument.typeLabel}</AppText> : null}
                  <AppText style={{ color: colors.text3 }}>
                    Current value {formatAmount(instrument?.value ?? 0, 'exact', 1)}
                  </AppText>
                </View>
                <IconButton
                  icon="x"
                  label={`Remove ${instrument?.name ?? 'asset'} from goal`}
                  onPress={() => {
                    const next = links.filter((_, currentIndex) => currentIndex !== index);
                    setValue('links', next, { shouldDirty: true, shouldValidate: true });
                  }}
                />
              </View>
            );
          })}
          <Button label="Link an asset" icon="plus" onPress={openLinkPicker} />
        </View>
      ) : null}
      {links.length === 0 && !locked ? (
        <>
          <Controller control={control} name="saved" render={({ field }) => (
            <FieldTitle title="Saved amount">
              <MoneyField label="Saved amount" accessibilityLabel="Goal saved amount" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.saved?.message} />
            </FieldTitle>
          )} />
          <Button label="Link an asset" icon="plus" onPress={openLinkPicker} />
        </>
      ) : null}
      {locked && links.length === 0 ? (
        <Button label="Link an asset" icon="plus" onPress={openLinkPicker} />
      ) : null}
      <Controller control={control} name="year" render={({ field }) => (
        <FieldTitle title="Target year">
          <IntegerField label="Target year" accessibilityLabel="Goal target year" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.year?.message} icon="calendar-outline" />
        </FieldTitle>
      )} />
      <Modal
        visible={pickerVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerVisible(false)}
        testID="goal-asset-picker-sheet-modal"
      >
        <View style={styles.modalBackdrop} testID="goal-asset-picker-sheet-backdrop">
          <View style={styles.modalCard} testID="goal-asset-picker-sheet">
            <Card style={{ gap: 12 }}>
            <View style={styles.modalHeader}>
              <IconButton
                icon="x"
                label="Close link investments"
                hint="Close without saving asset link changes."
                onPress={() => setPickerVisible(false)}
              />
              <AppText weight="bold" style={[typography.name, styles.modalTitle]}>Link investments</AppText>
              <IconButton
                icon="check"
                variant="primary"
                label="Save linked investments"
                hint="Apply selected asset links."
                onPress={saveLinkPicker}
              />
            </View>
            {goalName.length > 0 ? <AppText style={[typography.meta, styles.modalSubtitle]}>{goalName}</AppText> : null}
            <ScrollView style={styles.holdingPickerList} testID="goal-asset-picker-list">
              {instruments.map((instrument) => {
                const selected = draftLinks.some((link) => link.instrumentId === instrument.id);
                return (
                  <Pressable
                    key={instrument.id}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`Link ${instrument.name}${instrument.typeLabel ? `, ${instrument.typeLabel}` : ''}, current value ${formatAmount(instrument.value, 'exact', 1)}`}
                    accessibilityState={{ checked: selected }}
                    onPress={() => {
                      const next = selected
                        ? draftLinks.filter((link) => link.instrumentId !== instrument.id)
                        : [...draftLinks, { instrumentId: instrument.id }];
                      setDraftLinks(next);
                    }}
                    style={[styles.holdingPickerRow, { borderBottomColor: colors.border }]}
                  >
                    <View style={styles.holdingPickerText}>
                      <AppText weight="semibold">{instrument.name}</AppText>
                      <AppText style={typography.meta}>
                        {formatAmount(instrument.value, 'row', 1)}
                      </AppText>
                    </View>
                    <Feather name={selected ? 'check-square' : 'square'} size={20} color={selected ? colors.primary : colors.text3} />
                  </Pressable>
                );
              })}
            </ScrollView>
            </Card>
          </View>
        </View>
      </Modal>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  linkSection: { gap: 8 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  linkName: { flex: 1, gap: 2 },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.45)' },
  modalCard: { maxHeight: '90%', gap: 12 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalTitle: { flex: 1, textAlign: 'center' },
  modalSubtitle: { textAlign: 'center' },
  holdingPickerList: { maxHeight: 360 },
  holdingPickerRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  holdingPickerText: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  moneyField: { gap: 5 },
  moneyWrap: { minHeight: 48, flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14 },
  moneyCurrency: { fontSize: 15, marginRight: 8 },
  moneyInput: { flex: 1, minHeight: 46, paddingVertical: 8, fontFamily: 'Montserrat_500Medium', fontSize: 14 },
});
