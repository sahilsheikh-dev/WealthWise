import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AmountText } from '../src/components/AmountText';
import { FieldError } from '../src/components/form/FieldError';
import { FormErrorBanner } from '../src/components/form/FormErrorBanner';
import { FieldTitle } from '../src/components/form/FieldTitle';
import { FormScreen } from '../src/components/form/FormScreen';
import { PercentField } from '../src/components/form/PercentField';
import { IconButton } from '../src/components/IconButton';
import { AppText, Card } from '../src/components/ui';
import { useAppStore } from '../src/data/store';
import { useAppActions } from '../src/data/useAppData';
import { emergencyFundBaseline } from '../src/domain/ef';
import {
  activeEfBucketMetadata,
  efBucketMetadata,
  resolveEfAllocation,
  validateAllocation,
  type EfAllocation,
} from '../src/domain/efAllocation';
import { holdingValue } from '../src/domain/portfolio';
import { emergencyMinimumTarget, effectiveEmergencyTarget } from '../src/domain/goals';
import { makeEmergencyFundTargetFormSchema } from '../src/domain/schemas';
import type { EfCustomBucket } from '../src/domain/types';
import { formatAmount } from '../src/lib/amountDisplay';
import { todayISO } from '../src/lib/clock';
import { typography } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';

export { ScreenErrorBoundary as ErrorBoundary } from '../src/components/ScreenErrorBoundary';

function cleanEfMoney(value: string): string {
  const cleaned = value.replace(/[^\d.]/g, '');
  const [integer = '', ...fractionParts] = cleaned.split('.');
  const fraction = fractionParts.join('').slice(0, 2);
  return fractionParts.length > 0 ? `${integer}.${fraction}` : integer;
}

function groupEfMoney(value: string): string {
  const numeric = Number(value);
  if (!value || !Number.isFinite(numeric)) return value;
  const [integer = '', fraction] = value.split('.');
  const lastThree = integer.slice(-3);
  const rest = integer.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}` : lastThree;
  return fraction !== undefined ? `${grouped}.${fraction}` : grouped;
}

type AllocationFormValues = {
  target: string;
  allocation: Record<string, string>;
  customBuckets: EfCustomBucket[];
  links: Record<string, string[]>;
};

function toFormValues(
  sourceAllocation: Partial<EfAllocation> | null | undefined,
  customBuckets: EfCustomBucket[],
  links: Record<string, string[]>,
  target: string,
): AllocationFormValues {
  const allocation = resolveEfAllocation({
    efAllocation: sourceAllocation,
    efCustomBuckets: customBuckets,
  }).allocation;
  const amounts: Record<string, string> = {};
  for (const bucket of activeEfBucketMetadata(allocation, customBuckets, links)) {
    amounts[bucket.id] = String(allocation[bucket.id] ?? 0);
  }
  return {
    target,
    allocation: amounts,
    customBuckets: customBuckets.map((bucket) => ({ ...bucket })),
    links: Object.fromEntries(Object.entries(links).map(([id, holdingIds]) => [id, [...holdingIds]])),
  };
}

export default function EfAllocationFormScreen() {
  const { colors } = useTheme();
  const data = useAppStore((state) => state.data);
  const lastError = useAppStore((state) => state.lastError);
  const actions = useAppActions();
  const [formError, setFormError] = useState<string | undefined>();
  const [targetFocused, setTargetFocused] = useState(false);
  const [linkingBucketId, setLinkingBucketId] = useState<string | null>(null);
  const [draftBucketLinks, setDraftBucketLinks] = useState<string[]>([]);
  const today = useMemo(() => todayISO(), []);
  const baseline = emergencyFundBaseline(data.transactions, today).amount;
  const minimumTarget = emergencyMinimumTarget(baseline);
  const emergencyGoal = data.goals.find((goal) => goal.auto === 'ef');
  const targetSchema = useMemo(() => makeEmergencyFundTargetFormSchema(
    emergencyMinimumTarget(emergencyFundBaseline(data.transactions, today).amount),
  ), [data.transactions, today]);
  const { control, handleSubmit, setValue, formState: { isDirty, isSubmitting } } = useForm<AllocationFormValues>({
    defaultValues: toFormValues(
      data.efAllocation,
      data.efCustomBuckets,
      data.efBucketLinks,
      emergencyGoal
        ? String(effectiveEmergencyTarget(emergencyGoal, baseline).target)
        : String(Math.max(0.01, minimumTarget)),
    ),
  });
  const targetValue = useWatch({ control, name: 'target' });
  const allocationValues = useWatch({ control, name: 'allocation' });
  const customBuckets = useWatch({ control, name: 'customBuckets' });
  const links = useWatch({ control, name: 'links' });
  const linkedBucketIds = new Set(
    Object.entries(links).filter(([, holdingIds]) => holdingIds.length > 0).map(([id]) => id),
  );
  const bucketMetadata = efBucketMetadata(customBuckets).filter(({ id }) =>
    Object.hasOwn(allocationValues, id) || linkedBucketIds.has(id)
    || customBuckets.some((bucket) => bucket.id === id));
  const numericAllocation: EfAllocation = Object.fromEntries(
    bucketMetadata.map(({ id }) => [id, Number(allocationValues[id] ?? 0)]),
  );
  const allocationCheck = validateAllocation(numericAllocation, true, customBuckets);
  const allocationIsValid = typeof allocationCheck === 'object' && allocationCheck.valid;
  const allocationError = typeof allocationCheck === 'object' && !allocationCheck.valid
    ? allocationCheck.issues.join('. ')
    : undefined;
  const targetValidation = targetSchema.safeParse({ target: targetValue ?? '' });
  const targetError = targetValidation.success ? undefined : targetValidation.error.issues[0]?.message;

  const save = handleSubmit((values) => {
    const targetResult = targetSchema.safeParse({ target: values.target });
    if (!targetResult.success) {
      setFormError(targetResult.error.issues[0]?.message ?? 'Enter a valid Emergency Fund target.');
      return;
    }
    const nextAllocation: EfAllocation = Object.fromEntries(
      Object.entries(values.allocation).map(([id, value]) => [id, Number(value)]),
    );
    const validation = validateAllocation(nextAllocation, true, values.customBuckets);
    if (typeof validation !== 'object' || !validation.valid) {
      setFormError(typeof validation === 'object' ? validation.issues.join('. ') : 'The allocation could not be validated.');
      return;
    }
    setFormError(undefined);
    actions.saveEfPlan({
      customBuckets: values.customBuckets,
      allocation: nextAllocation,
      links: values.links,
      target: targetResult.data.target,
    });
    if (!useAppStore.getState().lastError) router.back();
  });

  const updateAllocation = (id: string, value: string) => {
    setValue('allocation', { ...allocationValues, [id]: value.replace(/[^\d.]/g, '') }, { shouldDirty: true });
    setFormError(undefined);
  };

  const setLinksForBucket = (bucketId: string, holdingIds: string[]) => {
    setValue('links', { ...links, [bucketId]: holdingIds }, { shouldDirty: true });
  };
  const openLinkingModal = (bucketId: string) => {
    setFormError(undefined);
    setDraftBucketLinks([...(links[bucketId] ?? [])]);
    setLinkingBucketId(bucketId);
  };
  const saveLinkingModal = () => {
    if (linkingBucketId !== null) {
      setLinksForBucket(linkingBucketId, draftBucketLinks);
    }
    setFormError(undefined);
    setLinkingBucketId(null);
  };
  const closeLinkingModal = () => {
    setFormError(undefined);
    setLinkingBucketId(null);
  };

  const linkedBucketName = bucketMetadata.find(({ id }) => id === linkingBucketId)?.label;
  const accessLabel = (access: EfCustomBucket['access']) =>
    access === 'instant' ? 'Instant access' : access === 'days' ? 'Within days' : 'Slow access';

  return (
    <>
      <FormScreen
        title="Edit Emergency Fund"
        onClose={() => router.back()}
        isDirty={isDirty}
        showDiscardAction={false}
        saveAction={{
          label: 'Save changes',
          disabled: isSubmitting || !allocationIsValid || !targetValidation.success,
          onPress: () => save(),
        }}
        footer={null}
      >
        <Controller control={control} name="target" render={({ field }) => {
          const displayedTarget = targetFocused ? field.value : groupEfMoney(field.value);
          return (
            <FieldTitle title="Target amount">
              <View style={styles.targetFieldGroup}>
                <View style={[
                  styles.targetBox,
                  { backgroundColor: colors.surface2, borderColor: targetError ? colors.err : colors.border },
                ]}>
                  <AppText weight="semibold" style={[styles.rupeePrefix, { color: colors.text2 }]}>₹</AppText>
                  <TextInput
                    keyboardType="decimal-pad"
                    accessibilityLabel="Emergency fund target"
                    value={displayedTarget}
                    onFocus={() => setTargetFocused(true)}
                    onBlur={() => {
                      setTargetFocused(false);
                      field.onBlur();
                    }}
                    onChangeText={(value) => {
                      field.onChange(cleanEfMoney(value));
                      setFormError(undefined);
                    }}
                    placeholder="0"
                    placeholderTextColor={colors.text3}
                    style={[styles.targetInput, typography.name, { color: colors.text1 }]}
                  />
                </View>
                <FieldError message={targetError} />
              </View>
            </FieldTitle>
          );
        }} />
        <FormErrorBanner message={lastError} />
        <Controller
          control={control}
          name="allocation"
          render={() => (
            <View style={styles.bucketList}>
              {bucketMetadata.map((metadata) => {
              return (
                <View key={metadata.id} style={[styles.bucketRow, { borderBottomColor: colors.border }]}>
                  <View style={styles.bucketLabel}>
                    <AppText weight="medium">{metadata.label}</AppText>
                    <AppText style={[styles.accessCaption, { color: colors.text3 }]}>
                      {accessLabel(metadata.access)} · {metadata.marketLinked ? 'Market-linked' : 'Stable'}
                    </AppText>
                  </View>
                  <View style={styles.percentWrap}>
                    <PercentField
                      size="compact"
                      accessibilityLabel={`${metadata.label} allocation percentage`}
                      value={allocationValues[metadata.id] ?? '0'}
                      onChangeText={(value) => updateAllocation(metadata.id, value)}
                    />
                  </View>
                  <IconButton
                    icon="edit-2"
                    label={`Edit ${metadata.label}`}
                    onPress={() => router.push({
                      pathname: '/ef-bucket-form',
                      params: { id: metadata.id },
                    })}
                  />
                  <IconButton
                    icon="link-2"
                    label={`Link assets: ${metadata.label}`}
                    onPress={() => openLinkingModal(metadata.id)}
                  />
                </View>
              );
              })}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add allocation"
                onPress={() => router.push('/ef-bucket-form')}
                style={[styles.addAllocationControl, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
                <Feather name="plus" size={20} color={colors.text1} />
              </Pressable>
            </View>
          )}
        />

        {formError ?? allocationError ? <FormErrorBanner message={formError ?? allocationError ?? ''} /> : null}
      </FormScreen>

      <Modal
        visible={linkingBucketId !== null}
        transparent
        animationType="slide"
        onRequestClose={closeLinkingModal}>
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <IconButton
                icon="x"
                label="Close link investments"
                hint="Close without saving asset link changes."
                onPress={closeLinkingModal}
              />
              <AppText weight="bold" style={[typography.name, styles.modalTitle]}>Link investments</AppText>
              <IconButton
                icon="check"
                variant="primary"
                label="Save linked investments"
                hint="Apply selected asset links."
                onPress={saveLinkingModal}
              />
            </View>
            <AppText style={[typography.meta, styles.modalSubtitle]}>{linkedBucketName ?? 'Choose holdings for this option.'}</AppText>
            <ScrollView style={styles.holdingPickerList}>
              {data.holdings.map((holding) => {
                const value = holdingValue(holding, todayISO());
                const selected = linkingBucketId !== null && draftBucketLinks.includes(holding.id);
                return (
                  <Pressable
                    key={holding.id}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`${holding.name}, ${formatAmount(value, 'exact', 1)}`}
                    accessibilityState={{ checked: selected }}
                    onPress={() => {
                      if (linkingBucketId === null) return;
                      const next = selected
                        ? draftBucketLinks.filter((id) => id !== holding.id)
                        : draftBucketLinks.length < 10 ? [...draftBucketLinks, holding.id] : draftBucketLinks;
                      if (!selected && draftBucketLinks.length >= 10) {
                        setFormError('Link up to 10 investments per option.');
                        return;
                      }
                      setFormError(undefined);
                      setDraftBucketLinks(next);
                    }}
                    style={[styles.holdingPickerRow, { borderBottomColor: colors.border }]}>
                    <View style={styles.holdingPickerText}>
                      <AppText weight="semibold">{holding.name}</AppText>
                      <AmountText value={value} tier="row" style={typography.meta} />
                    </View>
                    <Feather name={selected ? 'check-square' : 'square'} size={20} color={selected ? colors.primary : colors.text3} />
                  </Pressable>
                );
              })}
            </ScrollView>
            {formError ? <FormErrorBanner message={formError} /> : null}
          </Card>
        </View>
      </Modal>

    </>
  );
}

const styles = StyleSheet.create({
  targetFieldGroup: { gap: 4 },
  targetBox: { minHeight: 50, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  rupeePrefix: { fontSize: 16 },
  targetInput: { flex: 1, minHeight: 46, paddingVertical: 8 },
  bucketList: { gap: 2 },
  bucketRow: { minHeight: 62, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth },
  bucketLabel: { flex: 1, minWidth: 100, gap: 2 },
  accessCaption: { fontSize: 10, lineHeight: 13 },
  percentWrap: { width: 82 },
  addAllocationControl: {
    width: '100%',
    minHeight: 44,
    marginTop: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.45)' },
  modalCard: { maxHeight: '90%', gap: 12 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalTitle: { flex: 1, textAlign: 'center' },
  modalSubtitle: { textAlign: 'center' },
  holdingPickerList: { maxHeight: 360 },
  holdingPickerRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  holdingPickerText: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
