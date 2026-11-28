import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { AppText, Card } from './ui';
import { radii, typography } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

/**
 * Subscribe to the platform reduce-motion accessibility preference.
 * Falls back to false if the query is unavailable.
 */
export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    if (typeof AccessibilityInfo?.isReduceMotionEnabled === 'function') {
      void Promise.resolve(AccessibilityInfo.isReduceMotionEnabled())
        .then((enabled) => {
          if (active) setReduceMotion(Boolean(enabled));
        })
        .catch(() => undefined);
    }
    const subscription =
      typeof AccessibilityInfo?.addEventListener === 'function'
        ? AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
            if (active) setReduceMotion(Boolean(enabled));
          })
        : null;
    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);

  return reduceMotion;
}

export function SkeletonBlock({
  width = '100%',
  height = 14,
  borderRadius = radii.pill,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const canAnimate =
    !reduceMotion &&
    typeof Animated?.Value === 'function' &&
    typeof Animated?.loop === 'function' &&
    typeof Animated?.sequence === 'function' &&
    typeof Animated?.timing === 'function';
  const [opacity] = useState<Animated.Value | null>(() =>
    typeof Animated?.Value === 'function' ? new Animated.Value(0.65) : null,
  );

  useEffect(() => {
    if (!canAnimate || !opacity) {
      opacity?.setValue(1);
      return;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.95,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 650,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => {
      animation.stop();
    };
  }, [canAnimate, opacity]);

  const baseStyle: ViewStyle = {
    width,
    height,
    borderRadius,
    backgroundColor: colors.surface2,
  };

  if (!canAnimate || !opacity || typeof Animated?.View === 'undefined') {
    return (
      <View
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[baseStyle, { opacity: 1 }, style]}
      />
    );
  }

  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[baseStyle, { opacity }, style]}
    />
  );
}

export function SkeletonCard({
  label,
  lines = 3,
  testID,
}: {
  label: string;
  lines?: number;
  testID?: string;
}) {
  const widths: DimensionValue[] = ['58%', '92%', '76%', '84%'];
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      testID={testID}
    >
      <Card>
        <View style={styles.cardBody} accessible={false} importantForAccessibility="no-hide-descendants">
          {Array.from({ length: Math.max(1, lines) }, (_, index) => (
            <SkeletonBlock
              key={index}
              width={widths[index % widths.length]}
              height={index === 0 ? 16 : 12}
            />
          ))}
        </View>
      </Card>
    </View>
  );
}

export function SkeletonGroup({
  label,
  message,
  testID,
}: {
  label: string;
  message?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      accessibilityLiveRegion="polite"
      testID={testID}
      style={styles.group}
    >
      {message ? (
        <AppText style={[typography.meta, { color: colors.text2 }]}>{message}</AppText>
      ) : null}
      <View style={styles.groupBars} accessible={false} importantForAccessibility="no-hide-descendants">
        <SkeletonBlock width="72%" height={12} />
        <SkeletonBlock width="48%" height={10} />
      </View>
    </View>
  );
}

export function AppBootSkeleton() {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading WealthWise"
      accessibilityState={{ busy: true }}
      testID="app-boot-skeleton"
      style={[styles.bootRoot, { backgroundColor: colors.bg }]}
    >
      <View style={styles.bootHeader} accessible={false} importantForAccessibility="no-hide-descendants">
        <SkeletonBlock width={140} height={22} borderRadius={radii.pill} />
        <SkeletonBlock width={36} height={36} borderRadius={18} />
      </View>
      <SkeletonCard label="Loading WealthWise overview" lines={3} />
      <SkeletonCard label="Loading WealthWise accounts" lines={3} />
    </View>
  );
}

const styles = StyleSheet.create({
  cardBody: { gap: 10 },
  group: { minHeight: 44, justifyContent: 'center', gap: 8, paddingVertical: 6 },
  groupBars: { gap: 6 },
  bootRoot: { flex: 1, paddingTop: 56, gap: 12 },
  bootHeader: {
    paddingHorizontal: 20,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
