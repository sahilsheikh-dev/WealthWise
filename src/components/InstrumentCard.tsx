import { Pressable, StyleSheet, View } from 'react-native';

import type { InstrumentCardAction, InstrumentCardModel, InstrumentCardTextSegment } from '../domain/instrumentCard';
import { formatAmount } from '../lib/amountDisplay';
import { typography } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { AmountText } from './AmountText';
import { CardHeaderRow } from './CardHeaderRow';
import { AppText, Card } from './ui';

export function InstrumentCard({
  model,
  onAction,
}: {
  model: InstrumentCardModel;
  onAction: (action: InstrumentCardAction['id']) => void;
}) {
  const { colors } = useTheme();
  const gainColor = model.gainTone === 'ok'
    ? colors.ok
    : model.gainTone === 'err'
      ? colors.err
      : colors.text2;
  return (
    <Pressable
      testID={`asset-card-${model.kind}-${model.name}`}
      accessibilityRole="button"
      accessibilityLabel={`Open ${model.name} details`}
      accessibilityHint="Opens details for this asset"
      onPress={() => onAction(model.headerAction.id)}>
      <Card style={styles.card}>
        <CardHeaderRow
          title={<AppText weight="semibold" style={typography.name}>{model.name}</AppText>}
          value={<AmountText value={model.value} tier="tile" weight="bold" style={typography.amount} />}
        />
        <View style={styles.metaRow}>
          <AppText
            accessibilityLabel={describeAmountSegments(model.subtitle)}
            style={[typography.meta, styles.category, { color: colors.text3 }]}>
            {renderAmountSegments(model.subtitle)}
          </AppText>
          {model.description.length > 0 ? (
            <AppText
              accessibilityLabel={describeAmountSegments(model.description)}
              style={[typography.meta, styles.gain, { color: gainColor }]}>
              {renderAmountSegments(model.description)}
            </AppText>
          ) : null}
        </View>
      </Card>
    </Pressable>
  );
}

function renderAmountSegments(segments: InstrumentCardTextSegment[]) {
  return segments.map((segment, index) =>
    'text' in segment
      ? segment.text
      : <AmountText key={`${index}-${segment.amount}`} value={segment.amount} tier="tile" />,
  );
}

function describeAmountSegments(segments: InstrumentCardTextSegment[]) {
  return segments.map((segment) =>
    'text' in segment ? segment.text : formatAmount(segment.amount, 'exact', 1),
  ).join('');
}

const styles = StyleSheet.create({
  card: { gap: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  category: { flexShrink: 1 },
  gain: { flexShrink: 1, textAlign: 'right' },
});
