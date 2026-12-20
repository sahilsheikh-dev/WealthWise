import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AmountText } from '../src/components/AmountText';
import { AppHeader } from '../src/components/AppHeader';
import { AppText, Button, Card, EmptyState, ProgressBar, Screen } from '../src/components/ui';
import { useAppData } from '../src/data/useAppData';
import { emergencyFundBaseline, monthsCovered } from '../src/domain/ef';
import {
  allocateAmounts,
  activeEfBucketMetadata,
  resolveEfAllocation,
} from '../src/domain/efAllocation';
import { goalSavedFor } from '../src/domain/goalLinks';
import { effectiveEmergencyTarget, ensureEfGoal } from '../src/domain/goals';
import { holdingValue } from '../src/domain/portfolio';
import { formatAmount } from '../src/lib/amountDisplay';
import { todayISO } from '../src/lib/clock';
import { typography } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';

export { ScreenErrorBoundary as ErrorBoundary } from '../src/components/ScreenErrorBoundary';

function formatShortCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  const trim = (val: number) => String(Number(val.toFixed(1)));
  if (abs < 1_000) return `${sign}${Math.round(abs)}`;
  if (abs < 100_000) return `${sign}${trim(abs / 1_000)}k`;
  if (abs < 10_000_000) return `${sign}${trim(abs / 100_000)}L`;
  return `${sign}${trim(abs / 10_000_000)}Cr`;
}

export default function EmergencyFundScreen() {
  const { colors } = useTheme();
  const data = useAppData();
  const asOf = todayISO();
  const baseline = emergencyFundBaseline(data.transactions, asOf);
  const base = baseline.amount;
  const emergencyGoal = ensureEfGoal(data.goals, { expenseBaseline: base, asOf })
    .find((goal) => goal.auto === 'ef');
  if (!emergencyGoal) throw new Error('Emergency fund goal is missing.');

  const balance = goalSavedFor(emergencyGoal, data, asOf);
  const covered = monthsCovered(balance, base);
  const target = effectiveEmergencyTarget(emergencyGoal, base);
  const { allocation, repaired } = resolveEfAllocation(data);
  const targetAmounts = allocateAmounts(target.target, allocation, data.efCustomBuckets);
  const links = emergencyGoal.links;
  const hasLinkedAssets = links.some((link) =>
    data.holdings.some((holding) => holding.id === link.instrumentId));
  const bucketRows = activeEfBucketMetadata(allocation, data.efCustomBuckets, data.efBucketLinks).map((bucket) => {
    const holdings = (data.efBucketLinks[bucket.id] ?? []).flatMap((id) => {
      const holding = data.holdings.find((item) => item.id === id);
      const link = links.find((item) => item.instrumentId === id);
      return holding && link ? [{ holding, link }] : [];
    });
    const actual = holdings.reduce((sum, item) =>
      sum + holdingValue(item.holding, asOf), 0);
    const planned = targetAmounts[bucket.id] ?? 0;
    const rawPct = planned > 0 ? (actual / planned) * 100 : actual > 0 ? 100 : 0;
    return {
      bucket,
      targetPct: allocation[bucket.id] ?? 0,
      planned,
      actual,
      percent: Math.min(100, Math.max(0, rawPct)),
    };
  });
  const overallPct = target.target > 0 ? Math.min(100, Math.max(0, (balance / target.target) * 100)) : 0;
  const coveredValue = covered === null ? null : Math.trunc(covered * 10) / 10;
  const coveredLabel = coveredValue === null
    ? '—'
    : `${Number.isInteger(coveredValue) ? coveredValue.toFixed(0) : coveredValue.toFixed(1)} Months covered`;
  const openGoalEditor = () => router.push({ pathname: '/goal-form', params: { id: emergencyGoal.id } });

  const coverPeriodPrefix = baseline.source !== 'expenses'
    ? ''
    : baseline.isCurrentMonthOnly
      ? "Based on this month's expenses, your monthly expense is "
      : baseline.monthCount === 1
        ? 'Based on your last 1 month of expenses, your average monthly expense is '
        : `Based on your last ${baseline.monthCount} months of expenses, your average monthly expense is `;

  return (
    <Screen>
      <AppHeader
        title="Emergency fund"
        showBack
        fallbackHref="/(tabs)"
        showDefaultMenu={false}
        rightActions={[{
          icon: 'edit-2',
          label: 'Edit Emergency Fund',
          onPress: () => router.push('/ef-allocation-form'),
        }]}
      />
      <Card>
        <View testID="emergency-fund-hero-row" style={styles.heroAmountRow}>
          <AmountText value={balance} tier="hero" tone="primary" weight="bold" style={typography.big} />
          <AppText style={[typography.amount, { color: colors.text3 }]}> / </AppText>
          <AmountText value={target.target} tier="tile" style={[typography.amount, { color: colors.text3 }]} />
        </View>
        <View style={styles.progressRow}>
          <View style={styles.progressTrack}>
            <ProgressBar percent={overallPct} />
          </View>
          <AppText style={[typography.meta, styles.percentLabel, { color: colors.text2 }]}>
            {Math.round(overallPct)}%
          </AppText>
        </View>
        <AppText
          style={[typography.meta, styles.coverMessage, { color: colors.text3 }]}
          accessibilityLabel={baseline.source === 'expenses'
            ? `${coveredLabel} · ${coverPeriodPrefix}${formatAmount(base, 'exact', 1)}.`
            : baseline.source === 'salary'
              ? `${coveredLabel} · Based on your monthly income`
              : 'Add expenses to see cover'}>
          {baseline.source === 'expenses'
            ? `${coveredLabel} · ${coverPeriodPrefix}₹${formatShortCompact(base)}.`
            : baseline.source === 'salary'
              ? `${coveredLabel} · Based on your monthly income`
              : 'Add expenses to see cover'}
        </AppText>
      </Card>

      <Card>
        <AppText weight="semibold" style={styles.allocationTitle}>Allocation</AppText>
        {repaired ? (
          <AppText style={[typography.meta, { color: colors.text2 }]}>
            Your allocation was adjusted to total 100%. Check it in Edit Emergency Fund.
          </AppText>
        ) : null}
        {!hasLinkedAssets ? (
          <View style={styles.emptyAllocation}>
            <EmptyState title="No assets linked" />
            <Button label="Link assets" icon="link" onPress={openGoalEditor} />
          </View>
        ) : null}
        {bucketRows.map(({ bucket, planned, actual, percent }) => (
          <View
            key={bucket.id}
            testID={`emergency-fund-allocation-item-${bucket.id}`}
            style={[styles.bucketRow, { borderBottomColor: colors.border }]}>
            <View style={styles.bucketHeader}>
              <AppText weight="semibold" style={styles.bucketName}>{bucket.label}</AppText>
              <AppText
                style={[typography.meta, { color: colors.text2 }]}
                accessibilityLabel={`${formatAmount(actual, 'exact', 1)} of ${formatAmount(planned, 'exact', 1)}`}>
                <AmountText value={actual} tier="tile" />/<AmountText value={planned} tier="tile" />
              </AppText>
            </View>
            <View testID={`emergency-fund-progress-${bucket.id}`} style={styles.progressRow}>
              <View style={styles.progressTrack}>
                <ProgressBar percent={percent} />
              </View>
              <AppText style={[typography.meta, styles.percentLabel, { color: colors.text2 }]}>
                {Math.round(percent)}%
              </AppText>
            </View>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroAmountRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' },
  coverMessage: { marginTop: 8 },
  allocationTitle: { marginBottom: 8 },
  bucketRow: { gap: 6, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  bucketHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bucketName: { flex: 1 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  progressTrack: { flex: 1 },
  percentLabel: { width: 42, textAlign: 'right' },
  emptyAllocation: { gap: 8 },
});
