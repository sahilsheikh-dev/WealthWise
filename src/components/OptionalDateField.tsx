import { Feather } from '@expo/vector-icons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { formatDate } from '../lib/format';
import { typography } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { FieldError } from './form/FieldError';
import { AppText } from './ui';

function dateFromISO(value: string, fallback: string): Date {
  const source = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback;
  const [year, month, day] = source.split('-').map(Number);
  return new Date(year ?? 2000, (month ?? 1) - 1, day ?? 1);
}

function dateToISO(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}

export function OptionalDateField({
  label,
  value,
  onChange,
  fallbackDate,
  placeholder = 'Select date',
  error,
  accessibilityLabel,
  accessibilityHint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  fallbackDate: string;
  placeholder?: string;
  error?: string;
  accessibilityLabel: string;
  accessibilityHint?: string;
}) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  const [selected, setSelected] = useState(() => dateFromISO(value, fallbackDate));

  const onDateChange = (event: DateTimePickerEvent, date?: Date) => {
    if (event.type === 'dismissed') {
      if (Platform.OS === 'android') setVisible(false);
      return;
    }
    if (!date) return;
    setSelected(date);
    onChange(dateToISO(date));
    if (Platform.OS === 'android') setVisible(false);
  };

  return (
    <View style={styles.field}>
      <AppText style={[typography.meta, { color: colors.text2 }]}>{label}</AppText>
      <View style={[styles.row, { backgroundColor: colors.surface, borderColor: error ? colors.err : colors.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={error ? `Error: ${error}` : accessibilityHint}
          onPress={() => {
            setSelected(dateFromISO(value, fallbackDate));
            setVisible(true);
          }}
          style={styles.button}>
          <AppText style={{ color: value ? colors.text1 : colors.text3 }}>
            {value ? formatDate(value) : placeholder}
          </AppText>
        </Pressable>
        {value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label.toLowerCase()}`}
            onPress={() => onChange('')}
            style={styles.clear}>
            <Feather name="x" size={16} color={colors.text3} />
          </Pressable>
        ) : null}
      </View>
      <FieldError message={error} />
      {Platform.OS === 'ios' ? (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={() => setVisible(false)}>
          <View style={styles.overlay}>
            <View style={[styles.pickerCard, { backgroundColor: colors.surface }]}>
              <DateTimePicker
                value={selected}
                mode="date"
                display="spinner"
                onChange={onDateChange}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Done selecting date"
                onPress={() => setVisible(false)}
                style={[styles.done, { backgroundColor: colors.primaryDim }]}>
                <AppText weight="semibold" style={{ color: colors.primary }}>Done</AppText>
              </Pressable>
            </View>
          </View>
        </Modal>
      ) : visible ? (
        <DateTimePicker value={selected} mode="date" onChange={onDateChange} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 5 },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
  },
  button: { flex: 1, minHeight: 48, justifyContent: 'center', paddingHorizontal: 14 },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.4)' },
  pickerCard: { padding: 16, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  done: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
});
