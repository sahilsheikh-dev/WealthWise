import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { AmountText } from '../src/components/AmountText';
import { AppHeader } from '../src/components/AppHeader';
import { ListRow as SharedListRow } from '../src/components/ListRow';
import { SortSheetModal } from '../src/components/SortSheetModal';
import {
  AppText,
  Card,
  EmptyState,
  Screen,
} from '../src/components/ui';
import { useAppStore } from '../src/data/store';
import { useAppActions, useAppData } from '../src/data/useAppData';
import { useSort } from '../src/data/useSort';
import { valueStaleness } from '../src/domain/holdingActions';
import { holdingCapabilities } from '../src/domain/holdingCapabilities';
import { holdingFinancialSummary, isCashOrBankHoldingType } from '../src/domain/portfolio';
import { financialTypeLabel } from '../src/domain/typeLabels';
import { planSchedule, type ScheduleRow } from '../src/domain/schedule';
import type { InvestmentEntry } from '../src/domain/types';
import { suggestedValuationMethod } from '../src/domain/valuation';
import { formatAmount } from '../src/lib/amountDisplay';
import { todayISO } from '../src/lib/clock';
import { choiceAsync } from '../src/lib/confirm';
import { capitalizeLabel, formatDate } from '../src/lib/format';
import { SORT_OPTIONS, sortItems } from '../src/lib/sorting';
import { typography } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';

type PendingPlanRow = Pick<ScheduleRow, 'id' | 'dueDate' | 'amount' | 'status'> & {
  rowKind: 'pending-plan';
  date: ScheduleRow['dueDate'];
};
type ListRow = PendingPlanRow | InvestmentEntry;

export { ScreenErrorBoundary as ErrorBoundary } from '../src/components/ScreenErrorBoundary';

export default function InvestmentEntriesScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const holdingId = Array.isArray(id) ? id[0] : id;
  const data = useAppData();
  const actions = useAppActions();
  const [sortOpen, setSortOpen] = useState(false);
  const today = useMemo(() => todayISO(), []);
  const holding = data.holdings.find((item) => item.id === holdingId);
  const capabilities = holding ? holdingCapabilities(holding.type) : null;
  const entrySortList = holding?.kind === 'plan' ? 'logs' : 'entries';
  const entrySorting = useSort(entrySortList);
  const entries = useMemo(
    () => holding
      ? holding.logs
        .map((entry, sortCreatedIndex) => ({ ...entry, sortCreatedIndex }))
        .sort((left, right) => left.date.localeCompare(right.date) || left.id.localeCompare(right.id))
      : [],
    [holding],
  );
  const recurringPlan = useMemo(
    () => holding?.kind === 'plan' && capabilities?.recurring ? planSchedule(holding, today) : null,
    [capabilities?.recurring, holding, today],
  );
  const scheduledPaidEntryIds = new Set(
    recurringPlan?.rows.flatMap((row) => row.entryId ? [row.entryId] : []) ?? [],
  );
  const paidInvestmentEntries = holding?.kind === 'plan' && recurringPlan
    ? entrySorting.sort(entries.filter((entry) => scheduledPaidEntryIds.has(entry.id)))
    : [];
  const otherEntries = entrySorting.sort(
    entries.filter((entry) => !scheduledPaidEntryIds.has(entry.id)),
  );

  if (!holding) {
    return <Screen><AppHeader title="Asset details" showBack fallbackHref="/assets" /><EmptyState title="Holding not found" /></Screen>;
  }

  const financial = holdingFinancialSummary(holding, today);
  const cashOrBank = isCashOrBankHoldingType(holding.type);
  const method = holding.valuationMethod ?? suggestedValuationMethod(
    holding.type,
    holding.logs.some((entry) => entry.price !== undefined),
    holding.ratePct,
  );
  const valuationDate = method === 'unitsPrice'
    ? holding.priceAsOf
    : holding.kind === 'plan' ? holding.actualValueDate : holding.valueAsOf;
  const staleness = valueStaleness(valuationDate ?? undefined, today);
  const pendingPlanRows: PendingPlanRow[] = recurringPlan?.rows
    .filter((row) => row.status !== 'paid')
    .map(({ id, dueDate, amount, status }) => ({
      rowKind: 'pending-plan',
      id,
      dueDate,
      date: dueDate,
      amount,
      status,
    })) ?? [];
  const listRows: ListRow[] = sortItems(
    [...pendingPlanRows, ...otherEntries, ...paidInvestmentEntries],
    entrySortList,
    entrySorting.spec,
  );

  const routeEntryForm = (row: InvestmentEntry) => {
    router.push(`/investment-entry-form?holdingId=${encodeURIComponent(holding.id)}&entryId=${encodeURIComponent(row.id)}` as Href);
  };

  const renderHeader = () => (
    <View>
      <AppHeader
        title="Asset details"
        showBack
        fallbackHref="/assets"
        rightActions={[
          { icon: 'sort', iconFamily: 'material-community', label: 'Sort', onPress: () => setSortOpen(true) },
        ]}
        menu={[
          ...(capabilities?.entries ? [{
            label: 'Deposit',
            icon: 'plus' as const,
            onPress: () => router.push(`/investment-entry-form?holdingId=${encodeURIComponent(holding.id)}&kind=Deposit` as Href),
          }] : []),
          ...(financial.value >= 1 ? [{
            label: 'Withdraw',
            icon: 'arrow-down-left' as const,
            onPress: () => router.push(`/investment-entry-form?holdingId=${encodeURIComponent(holding.id)}&kind=Withdrawal` as Href),
          }] : []),
          ...(!cashOrBank ? [{
            label: method === 'unitsPrice' ? 'Update price' : 'Update value',
            icon: 'refresh-cw' as const,
            onPress: () => router.push(`/holding-valuation-form?id=${encodeURIComponent(holding.id)}` as Href),
          }] : []),
          ...(holding.kind === 'plan' && capabilities?.recurring ? [{
            label: holding.stopDate ? 'Resume investment' : 'Stop investment',
            icon: (holding.stopDate ? 'play' : 'pause') as 'play' | 'pause',
            onPress: () => {
              if (holding.stopDate) {
                void choiceAsync({
                  title: 'Resume investment?',
                  message: 'This restores the plan schedule from the next due after today.',
                  choices: [
                    { id: 'resume', label: 'Resume', destructive: false },
                  ],
                }).then((choice) => {
                  if (choice === 'resume') actions.resumePlan(holding.id);
                });
              } else {
                router.push(`/recurring-plan-stop-form?id=${encodeURIComponent(holding.id)}` as Href);
              }
            },
          }] : []),
          ...(holding.kind === 'plan' && capabilities?.recurring && (recurringPlan?.summary.overdue ?? 0) + (recurringPlan?.summary.ongoing ?? 0) > 0
            ? [{
              label: 'Clear past dues',
              icon: 'check-circle' as const,
              onPress: () => router.push(`/clear-dues?kind=plan&id=${encodeURIComponent(holding.id)}` as Href),
            }]
            : []),
          {
            label: 'Edit',
            icon: 'edit-2',
            onPress: () => router.push(`/investment-form?id=${encodeURIComponent(holding.id)}` as Href),
          },
          {
            label: 'Delete',
            icon: 'trash-2',
            destructive: true,
            onPress: () => {
              const linkedCount = data.transactions.filter((transaction) =>
                transaction.source?.kind === 'holding-entry' && transaction.source.parentId === holding.id,
              ).length;
              void choiceAsync({
                title: 'Delete investment?',
                message: `This removes ${holding.logs.length} entries and affects ${linkedCount} linked transactions.`,
                choices: [
                  { id: 'keep', label: 'Keep transactions' },
                  { id: 'delete', label: 'Delete everything', destructive: true },
                ],
              }).then((choice) => {
                if (choice !== 'keep' && choice !== 'delete') return;
                if (holding.kind === 'plan') actions.deletePlan(holding.id, { linkedTransactions: choice });
                else actions.deleteHolding(holding.id, { linkedTransactions: choice });
                if (!useAppStore.getState().lastError) router.back();
              });
            },
          },
        ]}
      />
      <Card>
        <AppText weight="semibold" style={typography.name}>{holding.name}</AppText>
        <View style={styles.summaryGrid}>
          {holding.type === 'Custom' ? (
            <View style={styles.summaryCell}>
              <AppText style={[typography.label, { color: colors.text3 }]}>Type</AppText>
              <AppText testID="investment-type-label" style={[typography.meta, styles.summaryValue]}>
                {financialTypeLabel(holding.type, holding.customTypeName)}
              </AppText>
            </View>
          ) : null}
          {holding.kind === 'plan' && capabilities?.recurring ? (
            <>
              <View style={styles.summaryCell}>
                <AppText style={[typography.label, { color: colors.text3 }]}>Plan</AppText>
                <AppText
                  style={[typography.meta, styles.summaryValue, { color: colors.text2 }]}
                  accessibilityLabel={`Recurring plan ${holding.frequency}, ${formatAmount(holding.amount, 'exact', 1)}, next due ${recurringPlan?.summary.nextDue?.dueDate ?? 'none'}`}>
                  {capitalizeLabel(holding.frequency)} · <AmountText value={holding.amount} tier="row" />
                </AppText>
              </View>
              <View style={styles.summaryCell}>
                <AppText style={[typography.label, { color: colors.text3 }]}>Next due</AppText>
                <AppText style={[typography.meta, styles.summaryValue, { color: colors.text2 }]}>
                  {recurringPlan?.summary.nextDue ? formatDate(recurringPlan.summary.nextDue.dueDate) : 'None'}
                </AppText>
              </View>
              <View testID="completed-investment-months-cell" style={styles.summaryCell}>
                <AppText style={[typography.label, { color: colors.text3 }]}>Completed months</AppText>
                <AppText
                  testID="completed-investment-months"
                  accessibilityLabel={`Completed ${recurringPlan?.summary.paid ?? 0} months`}
                  style={[typography.meta, styles.summaryValue]}>
                  {recurringPlan?.summary.paid ?? 0}
                </AppText>
              </View>
              <View testID="pending-investment-months-cell" style={styles.summaryCell}>
                <AppText style={[typography.label, { color: colors.text3 }]}>Pending months</AppText>
                <AppText
                  testID="pending-investment-months"
                  accessibilityLabel={`Pending ${pendingPlanRows.length} months`}
                  style={[typography.meta, styles.summaryValue]}>
                  {pendingPlanRows.length}
                </AppText>
              </View>
            </>
          ) : null}
          <View style={styles.summaryCell}>
            <AppText style={[typography.label, { color: colors.text3 }]}>Invested</AppText>
            <AppText accessibilityLabel={`Invested ${formatAmount(financial.invested, 'exact', 1)}`} style={[typography.amount, styles.summaryValue]}>
              <AmountText value={financial.invested} tier="row" />
            </AppText>
          </View>
          <View style={styles.summaryCell}>
            <AppText style={[typography.label, { color: colors.text3 }]}>{holding.valuationMethod === 'accrual' ? 'Estimated value' : cashOrBank ? 'Balance' : 'Current value'}</AppText>
            <AppText
              accessibilityLabel={`${cashOrBank ? 'Balance' : 'Current value'} ${formatAmount(financial.value, 'exact', 1)}`}
              style={[typography.amount, styles.summaryValue]}>
              <AmountText value={financial.value} tier="row" />
            </AppText>
          </View>
          <View style={styles.summaryCell}>
            <AppText style={[typography.label, { color: colors.text3 }]}>Value date</AppText>
            <AppText style={[typography.meta, styles.summaryValue]}>
              {valuationDate ? `Updated ${staleness.days ?? 0} days ago` : 'Value date unknown'}
            </AppText>
          </View>
          {holdingCapabilities(holding.type).returns ? (
            <View style={styles.summaryCell}>
              <AppText style={[typography.label, { color: colors.text3 }]}>Gain</AppText>
              <AppText style={[typography.amount, styles.summaryValue]} accessibilityLabel={`Gain ${formatAmount(financial.gain, 'exact', 1)}`}>
                {financial.gain >= 0 ? '+' : '-'}<AmountText value={Math.abs(financial.gain)} tier="row" />
                <AppText style={[typography.meta, { color: colors.text2 }]}>{formatReturn(financial.returnSummary)}</AppText>
              </AppText>
            </View>
          ) : null}
          {holding.maturityDate ? (
            <View style={styles.summaryCell}>
              <AppText style={[typography.label, { color: colors.text3 }]}>Maturity date</AppText>
              <AppText style={[typography.meta, styles.summaryValue]}>{formatDate(holding.maturityDate)}</AppText>
            </View>
          ) : null}
          {holding.kind === 'plan' && holding.stopDate ? (
            <View style={styles.summaryCell}>
              <AppText style={[typography.label, { color: colors.text3 }]}>Status</AppText>
              <AppText style={[typography.meta, styles.summaryValue, { color: colors.text2 }]}>Stopped {formatDate(holding.stopDate)}</AppText>
            </View>
          ) : null}
        </View>
        {(holding.valuationMethod === 'manual' || holding.valuationMethod === 'unitsPrice') && staleness.stale
          ? <AppText style={[typography.meta, styles.summaryLine, { color: colors.err }]}>Value is over 90 days old</AppText>
          : null}
        {financial.ledger.costRecovered ? (
          <AppText style={[typography.meta, styles.summaryLine, { color: colors.text3 }]}>Cost recovered</AppText>
        ) : null}
      </Card>
    </View>
  );

  return (
    <Screen scroll={false}>
      <FlatList<ListRow>
        data={listRows}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={<EmptyState title="No asset details" />}
        contentContainerStyle={styles.listContent}
        initialNumToRender={16}
        maxToRenderPerBatch={16}
        windowSize={9}
        renderItem={({ item }) => {
          if ('rowKind' in item) {
            return (
              <SharedListRow
                style={[styles.row, { borderColor: colors.border }]}
                accessibilityLabel={`Pending investment ${formatDate(item.dueDate)}, ${formatAmount(item.amount, 'exact', 1)}`}
              >
                <AppText weight="semibold">{formatDate(item.dueDate)} · Pending investment</AppText>
                <AmountText value={item.amount} tier="row" weight="bold" style={typography.amount} />
              </SharedListRow>
            );
          }
          return (
            <SharedListRow
              style={[styles.row, { borderColor: colors.border }]}
              editLabel="Edit investment detail"
              onEdit={() => routeEntryForm(item)}
              accessibilityLabel={`${formatDate(item.date)}, ${item.kind}, ${formatAmount(item.amount, 'exact', 1)}`}
            >
              <AppText weight="semibold">{formatDate(item.date)} · {item.kind}</AppText>
              <AppText style={[typography.meta, { color: colors.text3 }]}>{item.note}</AppText>
              {item.price !== undefined ? <AppText style={[typography.meta, { color: colors.text3 }]}>Price per unit {formatAmount(item.price, 'exact', 1)}</AppText> : null}
              <AmountText value={item.amount} tier="row" weight="bold" style={typography.amount} />
            </SharedListRow>
          );
        }}
      />
      <SortSheetModal
        visible={sortOpen}
        onClose={() => setSortOpen(false)}
        options={SORT_OPTIONS[entrySortList]}
        spec={entrySorting.spec}
        onChange={entrySorting.setSpec}
      />
    </Screen>
  );
}

function formatReturn(summary: ReturnType<typeof holdingFinancialSummary>['returnSummary']): string {
  const annualized = summary.annualizedLabel === 'XIRR' ? summary.xirr : summary.cagr;
  if (summary.annualizedLabel && annualized !== null) {
    return ` · ${summary.annualizedLabel} ${(annualized * 100).toFixed(1)}%`;
  }
  return summary.absoluteReturnPct === null
    ? ' · No return yet'
    : ` · ${summary.absoluteReturnPct.toFixed(1)}% absolute`;
}

const styles = StyleSheet.create({
  summaryLine: { marginTop: 7, fontSize: 12 },
  paidInvestmentsToggle: { marginHorizontal: 20, marginTop: 8, padding: 13, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  actions: { paddingHorizontal: 20, marginTop: 6, marginBottom: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexGrow: 1, minWidth: 100 },
  summaryGrid: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 12 },
  summaryCell: { width: '48%', gap: 3 },
  monthCountCell: { width: 'auto', flex: 1, minWidth: 0 },
  summaryValue: { minHeight: 18 },
  listContent: { paddingBottom: 120 },
  row: { marginHorizontal: 20, marginTop: 8, padding: 13, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, gap: 8 },
});
