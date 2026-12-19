import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { TopAnchoredSheet } from './TopAnchoredSheet';
import { IconButton } from './IconButton';
import { AppText } from './ui';
import { typography } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

const styles = StyleSheet.create({
  card: { width: '88%', maxWidth: 420 },
  scroll: { flexShrink: 1 },
  content: { paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, minWidth: 0 },
  option: {
    width: '100%',
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
  },
  optionText: { flex: 1, flexShrink: 1, textAlign: 'center' },
});

export type ApplyScopeOption<T extends string = string> = {
  value: T;
  label: string;
};

const DEFAULT_SCOPE_OPTIONS: readonly [ApplyScopeOption<'month'>, ApplyScopeOption<'following'>] = [
  { value: 'month', label: 'This month only' },
  { value: 'following', label: 'This and following months' },
];

export function ApplyScopeDialog<T extends string = 'month' | 'following'>({
  visible,
  onClose,
  onApply,
  description,
  title = 'Choose months',
  options,
}: {
  visible: boolean;
  onClose: () => void;
  onApply: (scope: T) => void;
  description?: string;
  title?: string;
  options?: readonly [ApplyScopeOption<T>, ApplyScopeOption<T>];
}) {
  const { colors } = useTheme();
  const applied = useRef(false);
  useEffect(() => {
    if (!visible) applied.current = false;
  }, [visible]);

  const apply = (scope: T) => {
    if (applied.current) return;
    applied.current = true;
    onApply(scope);
  };
  const resolvedOptions = options ?? (DEFAULT_SCOPE_OPTIONS as unknown as readonly [ApplyScopeOption<T>, ApplyScopeOption<T>]);

  return (
    <TopAnchoredSheet visible={visible} onClose={onClose} sheetTestID="apply-scope-dialog" centered contentStyle={styles.card}>
      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.content}>
          <View style={styles.header}>
            <AppText weight="bold" style={[typography.h1, styles.title]}>{title}</AppText>
            <IconButton icon="x" label="Close" onPress={onClose} />
          </View>
          {description ? <AppText>{description}</AppText> : null}
          {resolvedOptions.map((option) => (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityLabel={option.label}
              onPress={() => apply(option.value)}
              style={({ pressed }) => [
                styles.option,
                { backgroundColor: colors.surface2, borderColor: colors.border },
                pressed && { opacity: 0.76 },
              ]}>
              <AppText style={[typography.chip, styles.optionText, { color: colors.text2 }]}>
                {option.label}
              </AppText>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </TopAnchoredSheet>
  );
}
