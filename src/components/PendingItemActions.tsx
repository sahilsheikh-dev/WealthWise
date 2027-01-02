import { router } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';
import { useState } from 'react';

import { useAppStore } from '../data/store';
import { useAppActions } from '../data/useAppData';
import { duesThroughPreview, type ClearDueTarget, type DueTarget } from '../domain/dues';
import {
  pendingActionLabel,
  pendingItems,
  pendingTransactionType,
  type PendingItem,
} from '../domain/pending';
import { formatAmount } from '../lib/amountDisplay';
import { useUIStore } from '../data/uiStore';
import { IconButton } from './IconButton';
import { Button } from './ui';
import { PaidAmountDialog } from './PaidAmountDialog';

export function PendingItemActions({
  item,
  today,
  onClose,
  compact = false,
  comfortable = false,
  actionLabel,
  iconOnly = false,
}: {
  item: PendingItem;
  today: string;
  onClose?: () => void;
  compact?: boolean;
  comfortable?: boolean;
  actionLabel?: string;
  iconOnly?: boolean;
}) {
  const actions = useAppActions();
  const setActionToast = useUIStore((state) => state.setActionToast);
  const [paidDialogVisible, setPaidDialogVisible] = useState(false);

  const pay = () => {
    onClose?.();
    if (item.source.kind === 'maturity') {
      router.push({
        pathname: '/investment-entry-form',
        params: {
          holdingId: item.source.parentId,
          kind: 'Withdrawal',
          date: today,
          amount: String(item.amount),
        },
      });
      return;
    }
    if (item.source.kind === 'plan') {
      router.push({
        pathname: '/investment-entry-form',
        params: {
          holdingId: item.source.parentId,
          kind: 'Deposit',
          date: today,
          amount: String(item.amount),
        },
      });
      return;
    }
    if (item.source.kind === 'liability') {
      router.push({
        pathname: '/liability-payment-form',
        params: {
          liabilityId: item.source.parentId,
          kind: item.source.paymentKind,
          date: today,
          amount: String(item.amount),
        },
      });
      return;
    }
    router.push({
      pathname: '/transaction-form',
      params: {
        type: pendingTransactionType(item),
        category: item.category,
        date: today,
        amount: String(item.amount),
        pending: '1',
        ...(item.source.kind === 'income'
          ? {
            sourceKind: 'budget-income',
            sourceParentId: item.source.incomeId,
            sourceEntryId: item.id,
          }
          : item.source.kind === 'budget' && item.source.itemId
            ? {
              sourceKind: 'budget-item',
              sourceParentId: item.source.itemId,
              sourceEntryId: item.id,
            }
            : {}),
      },
    });
  };

  const clear = (actualAmount = item.amount, paymentDate = today) => {
    if (!item.actionable) return;
    let undo: (() => void) | undefined;
    let clearedAmount = item.amount;
    if (item.source.kind === 'budget' || item.source.kind === 'income') {
      const budget = useAppStore.getState().data;
      const budgetSource = item.source.kind === 'budget' ? item.source : undefined;
      const linkedHolding = budgetSource?.holdingId
        ? budget.holdings.find((holding) => holding.id === budgetSource.holdingId)
        : undefined;
      if (budgetSource?.holdingId && !linkedHolding) {
        Alert.alert('Could not clear planned item', 'The linked holding could not be found.');
        return;
      }
      if (linkedHolding?.kind === 'plan' && budgetSource) {
        const linkedDue = pendingItems(budget, budgetSource.month, today).find((candidate) =>
          candidate.source.kind === 'plan'
          && candidate.source.parentId === linkedHolding.id
          && candidate.actionable,
        );
        if (!linkedDue || linkedDue.source.kind !== 'plan') {
          Alert.alert('Could not clear planned item', 'No linked plan installment is ready to clear.');
          return;
        }
        const target: DueTarget = { kind: 'plan', id: linkedHolding.id };
        const entryId = paymentDate !== today
          ? actions.clearDue(target, linkedDue.source.slotId, actualAmount, undefined, paymentDate)
          : actions.clearDue(target, linkedDue.source.slotId, actualAmount);
        const state = useAppStore.getState();
        if (!entryId || state.lastError) {
          Alert.alert('Could not clear planned item', state.lastError ?? 'The linked plan installment could not be recorded.');
          return;
        }
        const transaction = state.data.transactions.find((row) =>
          row.source?.kind === 'holding-entry'
          && row.source.parentId === linkedHolding.id
          && row.source.entryId === entryId);
        if (!transaction) {
          Alert.alert('Could not clear planned item', 'The linked holding entry was not created.');
          return;
        }
        clearedAmount = transaction.amount;
        undo = () => {
          actions.undoClearDue(target, entryId);
          const error = useAppStore.getState().lastError;
          if (error) Alert.alert('Could not undo planned item', error);
        };
      } else if (linkedHolding?.kind === 'manual') {
        const target: ClearDueTarget = { kind: 'holding', id: linkedHolding.id };
        const entryId = paymentDate !== today
          ? actions.clearDue(target, undefined, actualAmount, item.title, paymentDate)
          : actions.clearDue(target, undefined, actualAmount, item.title);
        const state = useAppStore.getState();
        if (!entryId || state.lastError) {
          Alert.alert(
            'Could not clear planned item',
            state.lastError ?? 'The linked holding entry could not be created.',
          );
          return;
        }
        const transaction = state.data.transactions.find((row) =>
          row.source?.kind === 'holding-entry'
          && row.source.parentId === linkedHolding.id
          && row.source.entryId === entryId);
        if (!transaction) {
          Alert.alert('Could not clear planned item', 'The linked holding entry was not created.');
          return;
        }
        clearedAmount = actualAmount;
        undo = () => {
          actions.undoClearDue(target, entryId);
          const error = useAppStore.getState().lastError;
          if (error) Alert.alert('Could not undo planned item', error);
        };
      } else {
        const source =
          item.source.kind === 'income'
            ? ({ kind: 'budget-income', parentId: item.source.incomeId, entryId: item.id } as const)
            : item.source.kind === 'budget' && item.source.itemId
              ? ({ kind: 'budget-item', parentId: item.source.itemId, entryId: item.id } as const)
              : undefined;
        actions.addTransaction({
          type: pendingTransactionType(item),
          amount: actualAmount,
          category: item.category,
          note: item.source.kind === 'income' ? item.title : '',
          date: paymentDate,
          ...(source ? { source } : {}),
        });
        const state = useAppStore.getState();
        if (state.lastError) {
          Alert.alert('Could not clear planned item', state.lastError);
          return;
        }
        const transaction = state.data.transactions.at(-1);
        if (!transaction) {
          Alert.alert('Could not clear planned item', 'The transaction was not created.');
          return;
        }
        clearedAmount = transaction.amount;
        undo = () => {
          actions.deleteTransaction(transaction.id);
          const error = useAppStore.getState().lastError;
          if (error) Alert.alert('Could not undo planned item', error);
        };
      }
    } else {
      const source = item.source;
      if (source.kind !== 'plan' && source.kind !== 'liability'
        && source.kind !== 'policy' && source.kind !== 'maturity') return;
      const target: ClearDueTarget = source.kind === 'maturity'
        ? { kind: 'maturity', id: source.parentId }
        : { kind: source.kind, id: source.parentId };
      const entryId = paymentDate !== today
        ? actions.clearDue(target, source.slotId, actualAmount, undefined, paymentDate)
        : actions.clearDue(target, source.slotId, actualAmount);
      const state = useAppStore.getState();
      if (!entryId || state.lastError) {
        Alert.alert('Could not clear due', state.lastError ?? 'The due could not be recorded.');
        return;
      }
      const sourceKind = source.kind === 'plan' || source.kind === 'maturity'
        ? 'holding-entry'
        : source.kind === 'liability'
          ? 'liability-payment'
          : 'policy-payment';
      const transaction = state.data.transactions.find((row) =>
        row.source?.kind === sourceKind
        && row.source.parentId === source.parentId
        && row.source.entryId === entryId);
      if (!transaction) {
        Alert.alert('Could not clear due', 'The linked transaction was not created.');
        return;
      }
      clearedAmount = transaction.amount;
      undo = () => {
        actions.undoClearDue(target, entryId);
        const error = useAppStore.getState().lastError;
        if (error) Alert.alert('Could not undo payment', error);
      };
    }
    setActionToast({
      message: `${pendingActionLabel(pendingTransactionType(item))} ${formatAmount(clearedAmount, 'exact', 1)}`,
      actionLabel: 'Undo',
      onAction: undo,
    });
    onClose?.();
  };

  const clearThrough = async (actualAmount = item.amount, paymentDate = today) => {
    if (item.source.kind !== 'plan' && item.source.kind !== 'liability' && item.source.kind !== 'policy') return;
    if (!item.dueDate) {
      Alert.alert('Could not clear due', 'This due does not have a scheduled date.');
      return;
    }
    const target: DueTarget = { kind: item.source.kind, id: item.source.parentId };
    const preview = duesThroughPreview(useAppStore.getState().data, target, item.dueDate, today);
    if (preview.count === 0) {
      Alert.alert('Could not clear due', 'There are no unpaid dues through this date.');
      return;
    }
    const entryIds = paymentDate !== today
      ? actions.clearDuesThrough(target, item.dueDate, actualAmount, paymentDate)
      : actions.clearDuesThrough(target, item.dueDate, actualAmount);
    const state = useAppStore.getState();
    if (!entryIds || state.lastError) {
      Alert.alert('Could not clear due', state.lastError ?? 'The dues could not be recorded.');
      return;
    }
    const sourceKind = target.kind === 'plan'
      ? 'holding-entry'
      : target.kind === 'liability'
        ? 'liability-payment'
        : 'policy-payment';
    const transactions = entryIds.map((entryId) => state.data.transactions.find((row) =>
      row.source?.kind === sourceKind
      && row.source.parentId === target.id
      && row.source.entryId === entryId));
    if (transactions.some((transaction) => transaction === undefined)) {
      Alert.alert('Could not clear due', 'A linked transaction was not created for every payment.');
      return;
    }
    const total = transactions.reduce((sum, transaction) => sum + (transaction?.amount ?? 0), 0);
    setActionToast({
      message: `${pendingActionLabel(pendingTransactionType(item))} ${formatAmount(total, 'exact', 1)}`,
      actionLabel: 'Undo',
      onAction: () => {
        actions.undoClearDuesThrough(target, entryIds);
        const error = useAppStore.getState().lastError;
        if (error) Alert.alert('Could not undo payments', error);
      },
    });
    onClose?.();
  };

  if (compact) {
    const resolvedActionLabel = actionLabel ?? pendingActionLabel(pendingTransactionType(item));
    return (
      <>
        <PaidAmountDialog
          visible={paidDialogVisible}
          title={item.title}
          dueAmount={item.amount}
          dueDate={item.dueDate}
          defaultDate={today}
          actionLabel={pendingActionLabel(pendingTransactionType(item))}
          mode="save"
          onPaid={(amount, date) => {
            setPaidDialogVisible(false);
            if (item.actionable) clear(amount, date);
            else void clearThrough(amount, date);
          }}
          onNotPaid={() => setPaidDialogVisible(false)}
        />
        <View style={styles.actions}>
          {iconOnly ? (
            <IconButton
              icon="check"
              label={`Mark ${item.title} as ${resolvedActionLabel}`}
              hint={`Enter the amount and date to record ${resolvedActionLabel.toLowerCase()}.`}
              onPress={() => setPaidDialogVisible(true)}
            />
          ) : (
            <Button
              label={resolvedActionLabel}
              icon={!actionLabel ? 'check' : undefined}
              onPress={() => setPaidDialogVisible(true)}
              style={comfortable ? styles.comfortableCompactButton : styles.compactButton}
            />
          )}
        </View>
      </>
    );
  }

  const dialog = (
    <PaidAmountDialog
      visible={paidDialogVisible}
      title={item.title}
      dueAmount={item.amount}
      dueDate={item.dueDate}
      defaultDate={today}
      actionLabel={pendingActionLabel(pendingTransactionType(item))}
      mode="save"
      onPaid={(amount, date) => {
        setPaidDialogVisible(false);
        if (item.actionable) clear(amount, date);
        else void clearThrough(amount, date);
      }}
      onNotPaid={() => setPaidDialogVisible(false)}
    />
  );

  return (
    <>
      {dialog}
      {item.kind === 'budget' ? (
    <View style={styles.actions}>
      <Button label={item.source.kind === 'maturity' ? 'Receive' : 'Pay'} icon="credit-card" onPress={pay} />
      <Button label="Clear due" icon="check" onPress={() => setPaidDialogVisible(true)} style={styles.compactButton} />
    </View>
  ) : item.actionable ? (
    <View style={styles.actions}>
      <Button label={item.source.kind === 'maturity' ? 'Receive' : 'Pay'} icon="credit-card" onPress={pay} />
      <Button label="Clear due" icon="check" onPress={() => setPaidDialogVisible(true)} style={styles.compactButton} />
    </View>
  ) : (
    <View style={styles.actions}>
      <Button label="Clear due" icon="check" onPress={() => setPaidDialogVisible(true)} style={styles.compactButton} />
    </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  compactButton: { minHeight: 44, paddingHorizontal: 10, paddingVertical: 6 },
  comfortableCompactButton: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 8 },
});
