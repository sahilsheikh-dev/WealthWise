import { StyleSheet, Switch, View } from 'react-native';

import { AppText } from '../ui';
import { useTheme } from '../../theme/useTheme';

export function SwitchRow({ label, value, onValueChange, disabled = false }: {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View testID="switch-row" style={styles.row}>
      <View style={styles.labelControl}>
        <AppText style={styles.label}>{label}</AppText>
      </View>
      <View testID="switch-row-control" style={styles.switchControl}>
        <Switch
          accessibilityRole="switch"
          accessibilityLabel={label}
          disabled={disabled}
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: colors.surface3, true: colors.primaryDim }}
          thumbColor={value ? colors.primary : colors.text3}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  labelControl: {
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
  },
  label: {
    flexShrink: 1,
    lineHeight: 20,
    textAlignVertical: 'center',
  },
  switchControl: {
    minWidth: 51,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
