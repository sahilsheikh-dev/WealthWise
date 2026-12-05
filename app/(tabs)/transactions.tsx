import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { PanResponder, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { AmountText } from '../../src/components/AmountText';
import { AppHeader } from '../../src/components/AppHeader';
import { IconButton } from '../../src/components/IconButton';
import { MonthYearPicker } from '../../src/components/MonthYearPicker';
import { PendingItemActions } from '../../src/components/PendingItemActions';
import { PendingItemRow } from '../../src/components/PendingItemRow';
import { SortChip } from '../../src/components/SortChip';
import {
  AppText,
  Card,
  Chip,
  ChipRow,
  EmptyState,
  ListItem,
  Screen,
  SearchField,
  SectionTitle,
  StatPill,
  WarningBanner,
} from '../../src/components/ui';
import type { BackupMeta } from '../../src/data/metaStore';
import { metaStore } from '../../src/data/store';
import { useUIStore } from '../../src/data/uiStore';
import { useAppData } from '../../src/data/useAppData';
import { useSort } from '../../src/data/useSort';
import { customBudgetCategories } from '../../src/domain/budget';
import { budgetItemForTransaction } from '../../src/domain/budgetCategories';
import { availableBalance } from '../../src/domain/cashFlow';
import { shiftMonth } from '../../src/domain/dates';
import { findUnlinkedEntries } from '../../src/domain/instruments';
import { describeSource } from '../../src/domain/links';
import { pendingItemsWithMaturities, pendingTransactionType } from '../../src/domain/pending';
import { filterTransactions, groupByDate, monthSummary, transactionCategoryLabel } from '../../src/domain/transactions';
import {
  isReviewableTransactionDraft,
  type PendingTransactionDraft,
} from '../../src/domain/transactionDetection';
import type { Transaction } from '../../src/domain/types';
import { formatAmount } from '../../src/lib/amountDisplay';
import { todayISO } from '../../src/lib/clock';
import { confirmAsync } from '../../src/lib/confirm';
import { formatDate, formatMonth } from '../../src/lib/format';
import { SORT_OPTIONS } from '../../src/lib/sorting';
import { swipeIntent } from '../../src/lib/swipe';
import { removeTransactionDraft } from '../../src/lib/transactionDetectionDrafts';
import { buildDraftFormRoute } from '../../src/lib/transactionDetectionRuntime';
import {
  loadTransactionDetectionStatus,
  type TransactionDetectionStatusInfo,
} from '../../src/lib/transactionDetectionStatus';
import { typography } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';

type Filter = 'all' | Transaction['type'];
const transactionTone = {
  income: { tone: 'ok' as const, symbol: '+' },
  expense: { tone: 'err' as const, symbol: '-' },
  invest: { tone: 'primary' as const, symbol: '' },
};

export { ScreenErrorBoundary as ErrorBoundary } from '../../src/components/ScreenErrorBoundary';

export default function TransactionsScreen() {
  const params = useLocalSearchParams<{ category?: string; month?: string }>();
  const routeCategory = typeof params.category === 'string' ? params.category : '';
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const data = useAppData();
  const month = useUIStore((state) => state.txMonth);
  const setTxMonth = useUIStore((state) => state.setTxMonth);
  const sorting = useSort('transactions');
  const [filter, setFilter] = useState<Filter>('all');
  const [categoryOverride, setCategoryOverride] = useState<string | null>(null);
  const categoryFilter = categoryOverride ?? routeCategory;
  const [query, setQuery] = useState('');
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  const today = useMemo(() => todayISO(), []);
  const [touchingChips, setTouchingChips] = useState(false);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [detectionStatus, setDetectionStatus] = useState<TransactionDetectionStatusInfo | null>(null);
  const [pendingDrafts, setPendingDrafts] = useState<PendingTransactionDraft[]>([]);
  const visibleDrafts = useMemo(() => {
    return pendingDrafts.filter(isReviewableTransactionDraft);
  }, [pendingDrafts]);
  useEffect(() => {
    let active = true;
    let receivedSubscriptionUpdate = false;
    const refreshDetection = (updatedMeta?: BackupMeta) => {
      if (updatedMeta) {
        receivedSubscriptionUpdate = true;
        setPendingDrafts(updatedMeta.transactionDetection?.pendingDrafts ?? []);
      } else if (typeof metaStore?.getMeta === 'function') {
        void metaStore.getMeta().then((meta) => {
          if (active && !receivedSubscriptionUpdate) {
            setPendingDrafts(meta?.transactionDetection?.pendingDrafts ?? []);
          }
        });
      }
      void loadTransactionDetectionStatus(metaStore).then((status) => {
        if (active) setDetectionStatus(status);
      });
    };
    const unsub = typeof metaStore?.subscribe === 'function'
      ? metaStore.subscribe(refreshDetection)
      : () => undefined;
    refreshDetection();
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const discardDraft = (draftId: string) => {
    void confirmAsync({
      title: 'Discard detected draft?',
      message: 'Remove this draft without creating a transaction?',
      confirmLabel: 'Discard',
      destructive: true,
    }).then((confirmed) => {
      if (confirmed) void removeTransactionDraft(draftId);
    });
  };
  useEffect(() => {
    if (params.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month)) setTxMonth(params.month);
  }, [params.month, setTxMonth]);
  const monthPanResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_event, gesture) =>
      !touchingChips && swipeIntent({ dx: gesture.dx, dy: gesture.dy, vx: gesture.vx }) !== null,
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (_event, gesture) => {
      const intent = swipeIntent({ dx: gesture.dx, dy: gesture.dy, vx: gesture.vx });
      if (intent) setTxMonth(shiftMonth(month, intent === 'next' ? 1 : -1));
    },
  }), [month, setTxMonth, touchingChips]);
  const summary = useMemo(() => monthSummary(data.transactions, month), [data.transactions, month]);
  const budgetCategories = useMemo(() => customBudgetCategories(data), [data]);
  const monthPendingItems = useMemo(
    () => pendingItemsWithMaturities(data, month, today),
    [data, month, today],
  );
  const visiblePendingItems = useMemo(() => monthPendingItems.filter((item) => {
    const type = pendingTransactionType(item);
    return (filter === 'all' || type === filter)
      && (!categoryFilter || item.category === categoryFilter)
      && (!query || `${item.title} ${item.category}`.toLowerCase().includes(query.trim().toLowerCase()));
  }), [categoryFilter, filter, monthPendingItems, query]);
  const unlinkedCount = useMemo(() => findUnlinkedEntries(data).length, [data]);
  const position = useMemo(
    () => availableBalance(data.transactions, month, today),
    [data.transactions, month, today],
  );
  const creationOrder = useMemo(
    () => new Map(data.transactions.map((transaction, index) => [transaction.id, index])),
    [data.transactions],
  );
  const filteredRows = useMemo(
    () => filterTransactions(data.transactions, {
      month, type: filter, query, category: categoryFilter, customCategories: budgetCategories,
    }).map((transaction) => ({
      ...transaction,
      sortCreatedIndex: creationOrder.get(transaction.id) ?? 0,
    })),
    [budgetCategories, categoryFilter, creationOrder, data.transactions, filter, month, query],
  );
  const rows = useMemo(
    () => sorting.sort(filteredRows),
    [filteredRows, sorting],
  );
  const groups = useMemo(() => groupByDate(rows), [rows]);
  const hasMonthTransactions = data.transactions.some((item) => item.date.startsWith(month));
  return (
    <Screen scroll={false}>
      <View style={styles.gestureSurface} {...monthPanResponder.panHandlers}>
      <ScrollView testID="transactions-content-scroll" style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <AppHeader
          title="Transactions"
          rightActions={[
            {
              icon: 'filter',
              label: 'Filter',
              onPress: () => setFilterPanelOpen((open) => !open),
              expanded: filterPanelOpen,
            },
            { icon: 'calendar', label: 'Spending heat map', onPress: () => router.push('/spending-heatmap' as Href) },
            { icon: 'plus', label: 'Add transaction', onPress: () => router.push('/transaction-form') },
          ]}
        />
        {filterPanelOpen ? (
          <View
            testID="transaction-filter-panel"
            onTouchStart={() => setTouchingChips(true)}
            onTouchEnd={() => setTouchingChips(false)}
            onTouchCancel={() => setTouchingChips(false)}>
            <ChipRow>
              <SortChip options={SORT_OPTIONS.transactions} spec={sorting.spec} onChange={sorting.setSpec} />
              {(['all', 'income', 'expense', 'invest'] as const).map((item) => (
                <Chip
                  key={item}
                  label={item === 'all' ? 'All' : item === 'invest' ? 'Invested' : `${item[0]?.toUpperCase()}${item.slice(1)}`}
                  selected={filter === item}
                  onPress={() => setFilter(item)}
                />
              ))}
              {categoryFilter ? (
                <Chip
                  label={`Category: ${transactionCategoryLabel(categoryFilter, undefined, budgetCategories)} ×`}
                  selected
                  onPress={() => setCategoryOverride('')}
                />
              ) : null}
            </ChipRow>
          </View>
        ) : null}
        <View testID="available-balance-card" style={{marginTop: 10}}>
          <Card style={styles.cashCard}>
          <View style={styles.balanceSummary}>
            <View style={styles.balanceTitle}>
              <AppText style={[typography.meta, styles.balanceLabel, { color: colors.text3 }]} numberOfLines={1}>
                {position.label}{position.amount < 0 ? ' (Shortfall From ' + formatMonth(shiftMonth(month, -1)).slice(0, 3) + ')': ''}
              </AppText>
            </View>
            <View style={styles.balanceActions}>
              <View style={[styles.broughtForwardChip, { backgroundColor: colors.bg }]}>
                <AmountText value={position.amount} tier="tile" weight="bold" tone={position.amount < 0 ? 'err' : undefined} style={styles.balanceValue} />
              </View>
            </View>
          </View>
          </Card>
        </View>
        {detectionStatus && detectionStatus.status !== 'enabled' && detectionStatus.status !== 'unavailable' ? (
          <Pressable
            testID="transaction-detection-entry"
            accessibilityRole="button"
            accessibilityLabel={`Automatically detect transactions: ${detectionStatus.label}. ${detectionStatus.actionLabel}`}
            onPress={() => router.push('/transaction-detection' as Href)}
            style={[styles.unlinkedNotice, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <AppText>
              Automatically detect transactions ({detectionStatus.label}).{' '}
              {detectionStatus.pendingDraftCount > 0
                ? `${detectionStatus.pendingDraftCount} draft${detectionStatus.pendingDraftCount === 1 ? '' : 's'} ready. `
                : ''}
              <AppText weight="semibold" style={{ color: colors.primary }}>
                {detectionStatus.actionLabel}
              </AppText>
            </AppText>
          </Pressable>
        ) : null}
        {Platform?.OS === 'android' && visibleDrafts.length > 0 ? (
          <View testID="transactions-pending-drafts" style={styles.draftsSection}>
            <SectionTitle>Pending review drafts ({visibleDrafts.length})</SectionTitle>
            {visibleDrafts.map((draft) => (
                <View key={draft.id} style={styles.draftCardShell}>
                  <Pressable
                    testID={`transaction-review-draft-${draft.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Review detected transaction: ${draft.suggestedNote}`}
                    accessibilityHint="Opens the editable transaction form"
                    onPress={() => router.push(buildDraftFormRoute(draft) as Href)}
                    style={({ pressed }) => pressed && styles.draftPressed}>
                    <Card style={styles.draftCard}>
                      <View style={styles.draftInfo}>
                        <AppText style={[typography.name, styles.draftTitle, { color: colors.text1 }]}>
                          {draft.suggestedNote}
                        </AppText>
                        <AppText style={[typography.meta, styles.draftDetails, { color: colors.text3 }]}>
                          {draft.type === 'income' ? 'Credit' : 'Debit'} · {formatDate(draft.date)} · {draft.sourcePackage}
                        </AppText>
                      </View>
                      <View style={styles.draftFooter}>
                        <AppText style={[typography.meta, { color: colors.primary }]}>
                          Tap to review and edit
                        </AppText>
                        <AmountText
                          value={draft.amount}
                          tier="exact"
                          tone={draft.type === 'income' ? 'ok' : 'err'}
                          style={typography.amount}
                        />
                      </View>
                    </Card>
                  </Pressable>
                  <View style={styles.draftDiscardButton}>
                    <IconButton
                      icon="trash-2"
                      label="Discard detected draft"
                      variant="destructive"
                      onPress={() => discardDraft(draft.id)}
                    />
                  </View>
                </View>
            ))}
          </View>
        ) : null}
        <View testID="transactions-month-row" style={styles.monthRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={() => setTxMonth(shiftMonth(month, -1))}
            style={[styles.monthButton, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Feather name="chevron-left" size={18} color={colors.text2} />
          </Pressable>
          <Pressable
            testID="transactions-month-selector"
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={`Selected month: ${formatMonth(month)}`}
            accessibilityHint="Tap to jump to a month and year"
            accessibilityActions={[{ name: 'decrement', label: 'Previous month' }, { name: 'increment', label: 'Next month' }]}
            onPress={() => setMonthPickerOpen(true)}
            onAccessibilityAction={({ nativeEvent }) => {
              if (nativeEvent.actionName === 'decrement') setTxMonth(shiftMonth(month, -1));
              if (nativeEvent.actionName === 'increment') setTxMonth(shiftMonth(month, 1));
            }}
            style={styles.monthAdjustable}>
            <View style={styles.monthPickerTrigger}>
              <AppText weight="semibold" style={styles.monthLabel}>{formatMonth(month)}</AppText>
              <Feather name="chevron-down" size={16} color={colors.text3} />
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            onPress={() => setTxMonth(shiftMonth(month, 1))}
            style={[styles.monthButton, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Feather name="chevron-right" size={18} color={colors.text2} />
          </Pressable>
          {month !== today.slice(0, 7) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go to current month"
              onPress={() => {
                const currentMonth = today.slice(0, 7);
                setTxMonth(currentMonth);
                router.setParams({ month: currentMonth });
              }}
              style={[styles.todayButton, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Feather name="calendar" size={18} color={colors.text2} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.metrics}>
          <StatPill
            label="Income"
            value={<AmountText value={summary.income} tier="tile" />}
            accessibilityLabel={`Income, ${formatAmount(summary.income, 'exact', 1)}`}
            tone="ok"
          />
          <StatPill
            label="Expense"
            value={<AmountText value={summary.expense} tier="tile" />}
            accessibilityLabel={`Expense, ${formatAmount(summary.expense, 'exact', 1)}`}
            tone="err"
          />
          <StatPill
            label="Invested"
            value={<AmountText value={summary.invest} tier="tile" />}
            accessibilityLabel={`Invested, ${formatAmount(summary.invest, 'exact', 1)}`}
            tone="primary"
          />
        </View>
        {summary.earnedIncome === 0 ? (
          <WarningBanner>
            No earned income logged this month
          </WarningBanner>
        ) : null}

        {summary.overspend > 0 ? (
          <WarningBanner>
            Spending plus investing is {formatAmount(summary.overspend, 'exact', 1)} more than income this month
          </WarningBanner>
        ) : null}

        <View testID="transactions-search-section">
          <SearchField
            accessibilityLabel="Search transactions"
            placeholder="Search note or category"
            value={query}
            onChangeText={setQuery}
          />
          {unlinkedCount > 0 ? (
            <Pressable
              testID="unlinked-entry-notice"
              accessibilityRole="button"
              accessibilityLabel="Link missing transactions"
              onPress={() => router.push('/link-missing')}
              style={[styles.unlinkedNotice, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <AppText weight="semibold" style={{ color: colors.primary }}>Link missing transactions</AppText>
            </Pressable>
          ) : null}
        </View>

        {visiblePendingItems.length > 0 ? (
          <View testID="pending-items-section" style={styles.pendingSection}>
            <Card style={styles.pendingCard}>
              <View testID="pending-items-header" style={[styles.pendingHeader, { borderBottomColor: colors.border }]}>
                <AppText weight="semibold">
                  {visiblePendingItems.length === 1
                    ? '1 payment due of total '
                    : `${visiblePendingItems.length} payments due of total `}
                  <AmountText value={visiblePendingItems.reduce((total, item) => total + item.amount, 0)} tier="row" weight="semibold" />
                </AppText>
              </View>
              <View testID="pending-items-list" style={styles.pendingList}>
                {visiblePendingItems.map((item, index) => (
                  <PendingItemRow
                    key={item.id}
                    item={item}
                    transactionDue
                    last={index === visiblePendingItems.length - 1}
                    actions={(
                      <PendingItemActions
                        item={item}
                        today={today}
                        compact
                      />
                    )}
                  />
                ))}
              </View>
            </Card>
          </View>
        ) : null}

        <View testID="transactions-list" style={styles.list}>
          {!hasMonthTransactions ? (
            <EmptyState title="No transactions this month" subtitle="Try another month to see your activity." />
          ) : groups.length === 0 ? (
            <EmptyState title="No matching transactions" subtitle="Try another filter or search term." />
          ) : groups.map((group) => (
            <View key={group.date}>
              <AppText weight="bold" style={[styles.dateGroup, { color: colors.text3 }]}>{formatDate(group.date)}</AppText>
              {group.items.map((item) => {
                const tone = transactionTone[item.type];
                const linked = item.source
                  ? describeSource(data, item.source)
                  : null;
                const linkedBudgetItem = budgetItemForTransaction(data, item);
                const categoryLabel = transactionCategoryLabel(linkedBudgetItem?.name || item.category, item.type, budgetCategories);
                const itemTitle = (item.note && (!linked || item.note !== `${linked.label} deposit`))
                  ? item.note
                  : (item.note || categoryLabel);
                return (
                  <ListItem
                    key={item.id}
                    title={itemTitle}
                    subtitle={linked ? `${categoryLabel}\n→ ${linked.label}` : categoryLabel}
                    amount={`${tone.symbol}${formatAmount(item.amount, 'row', fontScale)}`}
                    accessibilityLabel={`${itemTitle}, ${categoryLabel}, ${tone.symbol}${formatAmount(item.amount, 'exact', 1)}`}
                    tone={tone.tone}
                    icon={item.type === 'income' ? 'arrow-down-left' : item.type === 'expense' ? 'arrow-up-right' : 'trending-up'}
                    onPress={() => router.push({ pathname: '/transaction-form', params: { id: item.id } })}
                  />
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
      </View>
      <MonthYearPicker
        visible={monthPickerOpen}
        month={month}
        onSelect={(nextMonth) => {
          setTxMonth(nextMonth);
          router.setParams({ month: nextMonth });
        }}
        onClose={() => setMonthPickerOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gestureSurface: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 100 },
  monthRow: { minHeight: 48, marginHorizontal: 20, marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 22 },
  todayButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 22 },
  monthLabel: { fontSize: 14 },
  monthAdjustable: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  monthPickerTrigger: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metrics: { marginHorizontal: 20, marginTop: 8, flexDirection: 'row', gap: 7 },
  filterRow: { minHeight: 44, marginHorizontal: 20, marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  filterScroller: { flex: 1, minWidth: 0 },
  filterChips: { alignItems: 'center', gap: 6 },
  rates: { marginHorizontal: 20, marginTop: 9, gap: 4 },
  savingsLine: { marginHorizontal: 20, marginTop: 9 },
  list: { marginHorizontal: 20, marginTop: 4 },
  pendingSection: { marginHorizontal: 20, marginTop: 8 },
  pendingCard: { marginHorizontal: 0, marginTop: 0, paddingVertical: 10, paddingHorizontal: 14 },
  pendingHeader: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  pendingList: { paddingTop: 4, gap: 4 },
  dateGroup: { marginTop: 14, marginBottom: 3, fontSize: 11 },
  cashCard: { marginHorizontal: 20, marginTop: 0, minHeight: 56, padding: 12, justifyContent: 'center', gap: 8 },
  draftsSection: { marginHorizontal: 20, marginTop: 8, gap: 8 },
  draftCardShell: { position: 'relative' },
  draftCard: { marginHorizontal: 0, marginTop: 0, paddingRight: 70, gap: 10 },
  draftInfo: { flex: 1, gap: 2 },
  draftTitle: { paddingRight: 4 },
  draftDetails: { paddingRight: 4 },
  draftFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  draftDiscardButton: { position: 'absolute', top: 14, right: 12, zIndex: 1 },
  draftPressed: { opacity: 0.8 },
  unlinkedNotice: { minHeight: 44, marginHorizontal: 20, marginTop: 8, paddingHorizontal: 12, paddingVertical: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  balanceSummary: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  balanceTitle: { flex: 1, minWidth: 0 },
  balanceLabel: { fontSize: 11 },
  balanceValue: { fontSize: 20 },
  balanceActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  broughtForwardChip: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, paddingHorizontal: 7, paddingVertical: 4 },
  balanceChipText: { fontSize: 10 },
});
