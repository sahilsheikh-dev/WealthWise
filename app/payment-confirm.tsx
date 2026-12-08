import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { AppHeader } from '../src/components/AppHeader';
import { PendingItemActions } from '../src/components/PendingItemActions';
import { AppText, Button, Card, Screen, SectionTitle } from '../src/components/ui';
import { useAppStore } from '../src/data/store';
import { monthKey, isValidISO } from '../src/domain/dates';
import {
  pendingActionLabel,
  pendingItems,
  pendingNotActionLabel,
  pendingTransactionType,
} from '../src/domain/pending';
import { formatAmount } from '../src/lib/amountDisplay';
import { todayISO } from '../src/lib/clock';
import { formatDate } from '../src/lib/format';
import { closeRouteSafely, singleParam } from '../src/lib/routeParams';
import { typography } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';

export { ScreenErrorBoundary as ErrorBoundary } from '../src/components/ScreenErrorBoundary';

export default function PaymentConfirmScreen() {
  const { colors } = useTheme();
  const data = useAppStore((state) => state.data);
  const params = useLocalSearchParams<{ dueItemId?: string; dueDate?: string }>();
  const dueItemId = singleParam(params.dueItemId);
  const dueDate = singleParam(params.dueDate);
  const today = todayISO();
  const validTarget = Boolean(dueItemId && dueDate && isValidISO(dueDate));
  const item = useMemo(() => {
    if (!validTarget || !dueDate || !dueItemId) return undefined;
    return pendingItems(data, monthKey(dueDate), today).find((candidate) =>
      candidate.id === dueItemId && candidate.dueDate === dueDate);
  }, [data, dueDate, dueItemId, today, validTarget]);

  return (
    <Screen>
      <AppHeader title="Payment reminder" showBack />
      {validTarget && !item ? (
        <>
          <SectionTitle>Already cleared</SectionTitle>
          <Card>
            <AppText style={[typography.meta, { color: colors.text2 }]}>
              This reminder is no longer outstanding.
            </AppText>
          </Card>
          <Button label="Close" onPress={() => closeRouteSafely('/(tabs)')} />
        </>
      ) : !item ? (
        <>
          <SectionTitle>Reminder unavailable</SectionTitle>
          <Card>
            <AppText style={[typography.meta, { color: colors.text2 }]}>
              This reminder does not contain a valid due.
            </AppText>
          </Card>
          <Button label="Close" onPress={() => closeRouteSafely('/(tabs)')} />
        </>
      ) : (
        <>
          <SectionTitle>Was this {pendingActionLabel(pendingTransactionType(item)).toLowerCase()}?</SectionTitle>
          <Card>
            <AppText weight="bold" style={typography.h1}>{item.title}</AppText>
            <AppText style={[typography.meta, { color: colors.text2 }]}>
              Due {item.dueDate ? formatDate(item.dueDate) : 'date unavailable'}
            </AppText>
            <AppText weight="semibold" style={[typography.h1, styles.amount]}>
              {formatAmount(item.amount, 'exact', 1)}
            </AppText>
            <PendingItemActions
              item={item}
              today={today}
              compact
              comfortable
              onClose={() => router.back()}
            />
          </Card>
          <Button
            label={pendingNotActionLabel(pendingTransactionType(item))}
            onPress={() => router.back()}
            style={styles.notPaid}
          />
        </>
      )}
    </Screen>
  );
}

const styles = {
  amount: { marginTop: 16, marginBottom: 18 },
  notPaid: { marginHorizontal: 20, marginTop: 10 },
};
