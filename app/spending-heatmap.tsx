import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { AmountText } from '../src/components/AmountText';
import { AppHeader } from '../src/components/AppHeader';
import { IconButton } from '../src/components/IconButton';
import {
  AppText,
  Card,
  Chip,
  ChipRow,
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
  type HeatmapBucket,
  type HeatmapDay,
  type HeatmapMetric,
  type HeatmapScaleMode,
} from '../src/domain/heatmap';
import { formatAmount } from '../src/lib/amountDisplay';
import { todayISO } from '../src/lib/clock';
import { formatMonth } from '../src/lib/format';
import { radii, typography } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const METRIC_OPTIONS: ReadonlyArray<{ id: HeatmapMetric; label: string }> = [
  { id: 'expense', label: 'Expense' },
  { id: 'income', label: 'Income' },
  { id: 'invest', label: 'Investment' },
];

const SCALE_OPTIONS: ReadonlyArray<{ id: HeatmapScaleMode; label: string }> = [
  { id: 'month-max', label: 'Month peak' },
  { id: 'trailing-12m-p95', label: '12-mo P95' },
];

function metricLabel(metric: HeatmapMetric): string {
  if (metric === 'income') return 'Income';
  if (metric === 'invest') return 'Investment';
  return 'Expense';
}

function bucketColors(
  metric: HeatmapMetric,
  bucket: HeatmapBucket,
  colors: ReturnType<typeof useTheme>['colors'],
): { bg: string; border: string } {
  if (bucket === 0) {
    return { bg: colors.surface2, border: colors.border };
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

  const bounds = useMemo(
    () => heatmapMonthBounds(data.transactions, today),
    [data.transactions, today],
  );

  const [metric, setMetric] = useState<HeatmapMetric>('expense');
  const [rawMonth, setRawMonth] = useState<string>(bounds.latestMonth);
  const [excludeNonEarnedInflows, setExcludeNonEarnedInflows] = useState<boolean>(false);
  const [scaleMode, setScaleMode] = useState<HeatmapScaleMode>('month-max');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const month = useMemo(() => clampHeatmapMonth(rawMonth, bounds), [rawMonth, bounds]);

  const heatmap = useMemo(
    () => buildMonthlyHeatmap(data.transactions, {
      month,
      metric,
      excludeNonEarnedInflows,
      scaleMode,
    }),
    [data.transactions, month, metric, excludeNonEarnedInflows, scaleMode],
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

  const legendItems = useMemo(() => {
    const [t1, t2, t3, t4] = heatmap.bucketThresholds;
    return [
      { bucket: 0 as HeatmapBucket, label: '0: None' },
      { bucket: 1 as HeatmapBucket, label: `L1: ≤ ${formatAmount(t1, 'tile', fontScale)}` },
      { bucket: 2 as HeatmapBucket, label: `L2: ≤ ${formatAmount(t2, 'tile', fontScale)}` },
      { bucket: 3 as HeatmapBucket, label: `L3: ≤ ${formatAmount(t3, 'tile', fontScale)}` },
      { bucket: 4 as HeatmapBucket, label: `L4: ≤ ${formatAmount(t4, 'tile', fontScale)}` },
    ];
  }, [fontScale, heatmap.bucketThresholds]);

  const navigateMonth = (delta: -1 | 1) => {
    const next = clampHeatmapMonth(shiftMonth(month, delta), bounds);
    setRawMonth(next);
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
            onPress={() => navigateMonth(-1)}
          />
          <View style={styles.monthLabelWrap}>
            <AppText weight="bold" style={styles.monthText}>
              {formatMonth(month)}
            </AppText>
            <AppText style={[styles.captionText, { color: colors.text3 }]}>
              {month}
            </AppText>
          </View>
          <IconButton
            icon="chevron-right"
            label="Next month"
            disabled={!canGoNext}
            onPress={() => navigateMonth(1)}
          />
        </View>

        <ChipRow>
          {METRIC_OPTIONS.map((option) => (
            <Chip
              key={option.id}
              label={option.label}
              accessibilityLabel={option.label}
              selected={metric === option.id}
              onPress={() => {
                setMetric(option.id);
                setSelectedDate(null);
              }}
            />
          ))}
        </ChipRow>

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

        <View style={styles.toggleWrap}>
          <ChipRow>
            {SCALE_OPTIONS.map((option) => (
              <Chip
                key={option.id}
                label={option.label}
                accessibilityLabel={option.label}
                selected={scaleMode === option.id}
                onPress={() => setScaleMode(option.id)}
              />
            ))}
          </ChipRow>
        </View>

        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <AppText style={[styles.captionText, { color: colors.text3 }]}>
              Month total
            </AppText>
            <AmountText value={heatmap.monthTotal} tier="exact" weight="bold" style={styles.summaryValue} />
          </View>
          <View style={styles.summaryItem}>
            <AppText style={[styles.captionText, { color: colors.text3 }]}>
              Active days
            </AppText>
            <AppText weight="bold" style={styles.summaryValue}>
              {heatmap.activeDays}/{heatmap.daysInMonth}
            </AppText>
          </View>
          <View style={styles.summaryItem}>
            <AppText style={[styles.captionText, { color: colors.text3 }]}>
              Peak day
            </AppText>
            <AmountText value={heatmap.maxDayTotal} tier="exact" weight="bold" style={styles.summaryValue} />
          </View>
        </View>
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

        <View style={styles.legendSection}>
          <AppText style={[styles.captionText, { color: colors.text3 }]}>
            Intensity legend
          </AppText>
          <View style={styles.legendRow}>
            {legendItems.map((item) => {
              const palette = bucketColors(metric, item.bucket, colors);
              return (
                <View
                  key={item.bucket}
                  style={[
                    styles.legendPill,
                    { backgroundColor: palette.bg, borderColor: palette.border },
                  ]}>
                  <AppText style={[styles.captionText, { color: colors.text1 }]}>
                    {item.label}
                  </AppText>
                </View>
              );
            })}
          </View>
        </View>
      </Card>

      <Card style={styles.sectionCard}>
        <SectionTitle>
          {selectedDay ? `${selectedDay.date} detail` : 'Day detail'}
        </SectionTitle>
        {selectedDay ? (
          selectedDay.transactions.length > 0 ? (
            <View style={styles.detailList}>
              <View style={styles.detailSummary}>
                <AppText style={{ color: colors.text2 }}>
                  {selectedDay.count} {selectedDay.count === 1 ? 'transaction' : 'transactions'}
                </AppText>
                <AmountText value={selectedDay.total} tier="exact" weight="bold" style={styles.summaryValue} />
              </View>
              {selectedDay.transactions.map((tx) => (
                <ListItem
                  key={tx.id}
                  title={tx.note.trim() || tx.category}
                  subtitle={tx.category}
                  amount={<AmountText value={tx.amount} tier="exact" />}
                />
              ))}
            </View>
          ) : (
            <EmptyState
              title="No activity on this day"
              subtitle={`No ${metricLabel(metric).toLowerCase()} transactions recorded on ${selectedDay.date}.`}
            />
          )
        ) : (
          <EmptyState
            title="Select a day"
            subtitle="Tap any day in the heat map to inspect its daily total and transactions."
          />
        )}
      </Card>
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
    marginBottom: 12,
  },
  monthLabelWrap: {
    alignItems: 'center',
    flex: 1,
    paddingHorizontal: 8,
  },
  monthText: {
    fontSize: 17,
    textAlign: 'center',
  },
  captionText: {
    fontSize: 12,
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
    minWidth: 96,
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
  legendSection: {
    marginTop: 12,
    gap: 6,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  legendPill: {
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  detailList: {
    gap: 8,
  },
  detailSummary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
});
