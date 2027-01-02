import { Modal, Pressable, StyleSheet, View } from 'react-native';

import type { SortOption, SortSpec } from '../lib/sorting';
import { typography } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { AppText } from './ui';

/**
 * Modal sheet presenting sort direction and sort options without an inline chip row.
 */
export function SortSheetModal({
  visible,
  onClose,
  options,
  spec,
  onChange,
}: {
  visible: boolean;
  onClose: () => void;
  options: readonly SortOption[];
  spec: SortSpec;
  onChange: (spec: SortSpec) => void;
}) {
  const { colors } = useTheme();
  const activeOption = options.find((option) => option.key === spec.key) ?? options[0];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close sort options"
          style={styles.backdrop}
          onPress={onClose}
        />
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <AppText weight="semibold" style={typography.h1}>Sort by</AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Sort direction ${spec.dir === 'asc' ? 'ascending' : 'descending'}`}
            onPress={() => onChange({ ...spec, dir: spec.dir === 'asc' ? 'desc' : 'asc' })}
            style={[styles.direction, { backgroundColor: colors.surface2 }]}>
            <AppText weight="medium">
              {spec.dir === 'asc' ? 'Ascending ↑' : 'Descending ↓'}
            </AppText>
            <AppText style={[typography.meta, { color: colors.text3 }]}>Tap to reverse</AppText>
          </Pressable>
          {options.map((option) => {
            const selected = activeOption?.key === option.key;
            return (
              <Pressable
                key={option.key}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                accessibilityState={{ selected }}
                onPress={() => {
                  onChange({ key: option.key, dir: spec.dir });
                  onClose();
                }}
                style={[styles.option, { borderColor: colors.border }]}>
                <AppText weight={selected ? 'semibold' : 'regular'}>{option.label}</AppText>
                {selected ? <AppText weight="bold" style={{ color: colors.primary }}>✓</AppText> : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 20, gap: 6 },
  direction: { minHeight: 48, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 6 },
  option: { minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
