import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { typography } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { AppText } from './ui';

function dateFromTime(value: string): Date {
  const [hourRaw, minuteRaw] = value.split(':').map(Number);
  const hour = typeof hourRaw === 'number' && Number.isInteger(hourRaw) && hourRaw >= 0 && hourRaw <= 23 ? hourRaw : 9;
  const minute = typeof minuteRaw === 'number' && Number.isInteger(minuteRaw) && minuteRaw >= 0 && minuteRaw <= 59 ? minuteRaw : 0;
  return new Date(2000, 0, 1, hour, minute, 0, 0);
}

function dateToTime(value: Date): string {
  return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
}

export function formatTime24To12(value: string): string {
  const [hourRaw, minuteRaw] = value.split(':').map(Number);
  const hour = typeof hourRaw === 'number' && Number.isInteger(hourRaw) ? hourRaw : 9;
  const minute = String(typeof minuteRaw === 'number' && Number.isInteger(minuteRaw) ? minuteRaw : 0).padStart(2, '0');
  const period = hour < 12 ? 'AM' : 'PM';
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minute} ${period}`;
}

export function TimeField({
  label = 'Time',
  value,
  onChange,
  accessibilityLabel = 'Select time',
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  const [selected, setSelected] = useState(() => dateFromTime(value));

  const onTimeChange = (event: DateTimePickerEvent, date?: Date) => {
    if (event.type === 'dismissed') {
      if (Platform.OS === 'android') setVisible(false);
      return;
    }
    if (!date) return;
    setSelected(date);
    onChange(dateToTime(date));
    if (Platform.OS === 'android') setVisible(false);
  };

  return (
    <View style={styles.field}>
      <AppText style={[typography.meta, { color: colors.text2 }]}>{label}</AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={() => {
          setSelected(dateFromTime(value));
          setVisible(true);
        }}
        style={[styles.button, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <AppText>{formatTime24To12(value)}</AppText>
      </Pressable>
      {Platform.OS === 'ios' ? (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={() => setVisible(false)}>
          <View style={styles.overlay}>
            <View style={[styles.pickerCard, { backgroundColor: colors.surface }]}>
              <DateTimePicker
                value={selected}
                mode="time"
                display="spinner"
                onChange={onTimeChange}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Done selecting time"
                onPress={() => setVisible(false)}
                style={[styles.done, { backgroundColor: colors.primaryDim }]}>
                <AppText weight="semibold" style={{ color: colors.primary }}>Done</AppText>
              </Pressable>
            </View>
          </View>
        </Modal>
      ) : visible ? (
        <DateTimePicker value={selected} mode="time" onChange={onTimeChange} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 5 },
  button: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.4)' },
  pickerCard: { padding: 16, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  done: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
});
