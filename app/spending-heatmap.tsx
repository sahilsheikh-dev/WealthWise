import { Feather } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { AmountText } from '../src/components/AmountText';
import { AppHeader } from '../src/components/AppHeader';
import { IconButton } from '../src/components/IconButton';
import { MonthYearPicker } from '../src/components/MonthYearPicker';
import {
  AppText,
  Card,
  Chip,
  EmptyState,
  ListItem,
  Screen,
  SectionTitle,
} from '../src/components/ui';
import { useAppData } from '../src/data/useAppData';
import { shiftMonth } from '../src/domain/dates';
import {
  buildMonthlyHeatmap,
  clampHeatmapMonth,
  heatmapMonthBounds,
  transactionMetric,
  type HeatmapBucket,
  type HeatmapDay,
  type HeatmapMetric,
} from '../src/domain/heatmap';
import { formatAmount } from '../src/lib/amountDisplay';
import { todayISO } from '../src/lib/clock';
import { formatFullDate, formatMonth } from '../src/lib/format';
import { radii, typography } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const METRIC_OPTIONS: ReadonlyArray<{ id: HeatmapMetric; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'income', label: 'Income' },
  { id: 'invest', label: 'Investment' },
  { id: 'expense', label: 'Expenses' },
];

function metricLabel(metric: HeatmapMetric): string {
  if (metric === 'all') return 'All activity';
  if (metric === 'income') return 'Income';
  if (metric === 'invest') return 'Investment';
  return 'Expenses';
}

function bucketColors(
  metric: HeatmapMetric,
  bucket: HeatmapBucket,
  colors: ReturnType<typeof useTheme>['colors'],
): { bg: string; border: string } {
  if (bucket === 0) {
    return { bg: colors.surface2, border: colors.border };
  }
  if (metric === 'all') {
    return {
      bg: bucket >= 3 ? colors.primaryDim : colors.surface3,
      border: bucket >= 2 ? colors.primary : colors.border,
    };
  }
  if (metric === 'income') {
    return {
      bg: bucket >= 3 ? colors.okDim : colors.surface3,
      border: bucket >= 2 ? colors.ok : colors.border,
    };
  }
  if (metric === 'invest') {
    return {
      bg: bucket >= 3 ? colors.purpleDim : colors.surface3,
      border: bucket >= 2 ? colors.purple : colors.border,
    };
  }
  return {
    bg: bucket >= 3 ? colors.errDim : colors.surface3,
    border: bucket >= 2 ? colors.err : colors.border,
  };
}

export default function SpendingHeatmapScreen() {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const data = useAppData();
  const today = useMemo(() => todayISO(), []);
  const currentMonth = today.slice(0, 7);

  const bounds = useMemo(
    () => heatmapMonthBounds(data.transactions, today),
    [data.transactions, today],
  );

  const [metric, setMetric] = useState<HeatmapMetric>('all');
  const [rawMonth, setRawMonth] = useState<string>(bounds.latestMonth);
  const [excludeNonEarnedInflows, setExcludeNonEarnedInflows] = useState<boolean>(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [monthPickerOpen, setMonthPickerOpen] = useState<boolean>(false);

  const month = useMemo(() => clampHeatmapMonth(rawMonth, bounds), [rawMonth, bounds]);

  const heatmap = useMemo(
    () => buildMonthlyHeatmap(data.transactions, {
      month,
      metric,
      excludeNonEarnedInflows,
    }),
    [data.transactions, month, metric, excludeNonEarnedInflows],
  );

  const canGoPrev = month > bounds.earliestMonth;
  const canGoNext = month < bounds.latestMonth;

  const calendarRows = useMemo(() => {
    const cells: Array<HeatmapDay | null> = [
      ...Array.from({ length: heatmap.firstWeekdayIndex }, () => null),
      ...heatmap.days,
    ];
    while (cells.length % 7 !== 0) cells.push(null);
    const rows: Array<Array<HeatmapDay | null>> = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }
    return rows;
  }, [heatmap]);

  const selectedDay = useMemo(
    () => heatmap.days.find((day) => day.date === selectedDate) ?? null,
    [heatmap.days, selectedDate],
  );

  const selectedBreakdown = useMemo(() => {
    if (!selectedDay || metric !== 'all') return null;
    let income = 0;
    let invest = 0;
    let expense = 0;
    for (const tx of selectedDay.transactions) {
      const kind = transactionMetric(tx);
      if (kind === 'income') income += tx.amount;
      else if (kind === 'invest') invest += tx.amount;
      else expense += tx.amount;
    }
    return [
      { label: 'Income', value: income },
      { label: 'Investment', value: invest },
      { label: 'Expenses', value: expense },
    ];
  }, [metric, selectedDay]);

  const selectMonth = (nextRaw: string) => {
    setRawMonth(clampHeatmapMonth(nextRaw, bounds));
    setSelectedDate(null);
  };

  return (
    <Screen>
      <AppHeader
        title="Spending heat map"
        showBack
        backLabel="Back to Transactions"
        fallbackHref="/"
      />

      <Card style={styles.sectionCard}>
        <View style={styles.monthBar}>
          <IconButton
            icon="chevron-left"
            label="Previous month"
            disabled={!canGoPrev}
            onPress={() => selectMonth(shiftMonth(month, -1))}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Select month and year"
            onPress={() => setMonthPickerOpen(true)}
            style={styles.monthLabelWrap}>
            <View style={styles.monthTriggerRow}>
              <AppText weight="bold" style={styles.monthText}>
                {formatMonth(month)}
              </AppText>
              <Feather name="chevron-down" size={16} color={colors.text3} />
            </View>
            <AppText style={[styles.captionText, { color: colors.text3 }]}>
              {month}
            </AppText>
          </Pressable>
          <IconButton
            icon="chevron-right"
            label="Next month"
            disabled={!canGoNext}
            onPress={() => selectMonth(shiftMonth(month, 1))}
          />
          {month !== currentMonth ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go to current month"
              onPress={() => selectMonth(currentMonth)}
              style={[styles.todayButton, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
              <Feather name="calendar" size={18} color={colors.text2} />
            </Pressable>
          ) : null}
        </View>

        <View accessibilityRole="tablist" style={styles.metricRow}>
          {METRIC_OPTIONS.map((option) => {
            const active = metric === option.id;
            return (
              <Pressable
                key={option.id}
                accessibilityRole="tab"
                accessibilityLabel={option.label}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setMetric(option.id);
                  setSelectedDate(null);
                }}
                style={[
                  styles.metricButton,
                  {
                    backgroundColor: active ? colors.primaryDim : colors.surface2,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}>
                <AppText
                  weight={active ? 'semibold' : 'regular'}
                  style={[
                    styles.metricLabel,
                    { color: active ? colors.primary : colors.text2 },
                  ]}>
                  {option.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {metric === 'income' ? (
          <View style={styles.toggleWrap}>
            <Chip
              label="Exclude non-earned inflows"
              accessibilityLabel="Exclude non-earned inflows"
              selected={excludeNonEarnedInflows}
              onPress={() => setExcludeNonEarnedInflows((prev) => !prev)}
            />
          </View>
        ) : null}

      </Card>

      <Card style={styles.sectionCard}>
        <SectionTitle>Monthly activity</SectionTitle>

        <View style={styles.weekHeader}>
          {WEEKDAYS.map((day) => (
            <View key={day} style={styles.weekHeaderCell}>
              <AppText style={[styles.captionText, { color: colors.text3 }]}>
                {day}
              </AppText>
            </View>
          ))}
        </View>

        {calendarRows.map((row, rowIndex) => (
          <View key={`row-${rowIndex}`} style={styles.gridRow}>
            {row.map((day, colIndex) => {
              if (!day) {
                return <View key={`empty-${rowIndex}-${colIndex}`} style={styles.emptyCell} />;
              }
              const isSelected = selectedDate === day.date;
              const palette = bucketColors(metric, day.bucket, colors);
              const label = `${day.date}, ${metricLabel(metric)} ${formatAmount(day.total, 'exact', fontScale)}, level ${day.bucket} of 4, ${day.count} transactions`;
              return (
                <Pressable
                  key={day.date}
                  testID={`heatmap-day-${day.date}`}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setSelectedDate(day.date)}
                  style={[
                    styles.dayCell,
                    {
                      backgroundColor: palette.bg,
                      borderColor: isSelected ? colors.primary : palette.border,
                      borderWidth: isSelected ? 2 : day.bucket >= 3 ? 1.5 : 1,
                    },
                  ]}>
                  {metric === 'all' ? (
                    <View style={styles.overlapColorRow}>
                      {day.incomeTotal > 0 ? (
                        <View testID="heatmap-color-income" style={[styles.overlapColorSegment, { backgroundColor: colors.ok }]} />
                      ) : null}
                      {day.investmentTotal > 0 ? (
                        <View testID="heatmap-color-investment" style={[styles.overlapColorSegment, { backgroundColor: colors.purple }]} />
                      ) : null}
                      {day.expenseTotal > 0 ? (
                        <View testID="heatmap-color-expense" style={[styles.overlapColorSegment, { backgroundColor: colors.err }]} />
                      ) : null}
                    </View>
                  ) : null}
                  <AppText weight="semibold" style={styles.dayNumber}>
                    {day.dayOfMonth}
                  </AppText>
                  <AppText style={[typography.label, { color: colors.text2 }]}>
                    {day.bucket > 0 ? `L${day.bucket}` : '·'}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ))}
      </Card>

      <Card style={styles.sectionCard}>
        <SectionTitle>Day detail</SectionTitle>
        {selectedDay ? (
          <View style={styles.detailList}>
            <AppText weight="semibold" style={[styles.detailSubtitle, { color: colors.text2 }]}>
              {formatFullDate(selectedDay.date)}
            </AppText>
            {selectedDay.transactions.length > 0 ? (
              <>
                <View style={styles.detailSummary}>
                  <AppText style={{ color: colors.text2 }}>
                    {selectedDay.count} {selectedDay.count === 1 ? 'transaction' : 'transactions'}
                  </AppText>
                  <AmountText value={selectedDay.total} tier="exact" weight="bold" style={styles.summaryValue} />
                </View>
                {selectedBreakdown ? (
                  <View style={styles.breakdownRow}>
                    {selectedBreakdown.map((item) => (
                      <View
                        key={item.label}
                        style={[styles.breakdownPill, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
                        <AppText style={[styles.captionText, { color: colors.text3 }]}>
                          {item.label}
                        </AppText>
                        <AmountText value={item.value} tier="exact" weight="semibold" style={styles.captionText} />
                      </View>
                    ))}
                  </View>
                ) : null}
                {selectedDay.transactions.map((tx) => (
                  <ListItem
                    key={tx.id}
                    title={tx.note.trim() || tx.category}
                    subtitle={tx.category}
                    amount={<AmountText value={tx.amount} tier="exact" />}
                  />
                ))}
              </>
            ) : (
              <EmptyState
                title="No activity on this day"
                subtitle={`No ${metricLabel(metric).toLowerCase()} transactions recorded on ${formatFullDate(selectedDay.date)}.`}
              />
            )}
          </View>
        ) : (
          <EmptyState
            title="Select a day"
            subtitle="Tap any day in the heat map to inspect its daily total and transactions."
          />
        )}
      </Card>

      <MonthYearPicker
        visible={monthPickerOpen}
        month={month}
        minMonth={bounds.earliestMonth}
        maxMonth={bounds.latestMonth}
        onSelect={(nextMonth) => {
          selectMonth(nextMonth);
          setMonthPickerOpen(false);
        }}
        onClose={() => setMonthPickerOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  sectionCard: {
    marginBottom: 14,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 12,
  },
  monthLabelWrap: {
    alignItems: 'center',
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  monthTriggerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  monthText: {
    fontSize: 17,
    textAlign: 'center',
  },
  todayButton: {
    width: 44,
    minHeight: 44,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionText: {
    fontSize: 12,
  },
  metricRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    width: '100%',
  },
  metricButton: {
    flexBasis: '48%',
    flexGrow: 1,
    minHeight: 40,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  metricLabel: {
    fontSize: 12,
    textAlign: 'center',
  },
  toggleWrap: {
    marginTop: 10,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 14,
  },
  summaryItem: {
    minWidth: 110,
    flex: 1,
    gap: 2,
  },
  summaryValue: {
    fontSize: 16,
  },
  weekHeader: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 6,
  },
  weekHeaderCell: {
    flex: 1,
    alignItems: 'center',
  },
  gridRow: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 4,
  },
  emptyCell: {
    flex: 1,
    minHeight: 44,
    minWidth: 44,
  },
  dayCell: {
    flex: 1,
    minHeight: 44,
    minWidth: 44,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  dayNumber: {
    fontSize: 12,
  },
  overlapColorRow: {
    width: '70%',
    height: 4,
    flexDirection: 'row',
    gap: 2,
    marginBottom: 2,
  },
  overlapColorSegment: {
    flex: 1,
    borderRadius: 2,
  },
  detailList: {
    gap: 8,
    paddingHorizontal: 0,
  },
  detailSubtitle: {
    fontSize: 14,
    marginBottom: 2,
    marginLeft: 0,
    paddingLeft: 0,
  },
  detailSummary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  breakdownRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 4,
  },
  breakdownPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 2,
  },
});
