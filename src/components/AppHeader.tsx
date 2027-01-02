import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import { typography } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { routeKindForPath } from '../lib/routeKinds';
import { HeaderMenu, type HeaderMenuItem } from './HeaderMenu';
import { AppText } from './ui';
import { useAppMenu } from './useAppMenu';

export type AppHeaderAction =
  | {
    icon: keyof typeof Feather.glyphMap;
    iconFamily?: 'feather';
    label: string;
    onPress: () => void;
    disabled?: boolean;
    destructive?: boolean;
    expanded?: boolean;
    showIndicator?: boolean;
  }
  | {
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    iconFamily: 'material-community';
    label: string;
    onPress: () => void;
    disabled?: boolean;
    destructive?: boolean;
    expanded?: boolean;
    showIndicator?: boolean;
  };

export type AppHeaderMenuItem = Omit<HeaderMenuItem, 'onPress'> & { onPress: () => void };

export function AppHeader({
  title,
  titleStyle,
  titleWeight = 'bold',
  subtitle,
  subtitleStyle,
  subtitleWeight,
  showBack = false,
  backLabel = 'Go back',
  fallbackHref = '/',
  rightActions = [],
  menu,
  menuPlacement = 'trailing',
  showDefaultMenu,
  menuIndicator = false,
}: {
  title: string;
  titleStyle?: StyleProp<TextStyle>;
  titleWeight?: 'regular' | 'medium' | 'semibold' | 'bold';
  subtitle?: string;
  subtitleStyle?: StyleProp<TextStyle>;
  subtitleWeight?: 'regular' | 'medium' | 'semibold' | 'bold';
  showBack?: boolean;
  backLabel?: string;
  fallbackHref?: '/' | '/(tabs)' | '/assets' | '/liabilities' | '/emergency-fund';
  rightActions?: AppHeaderAction[];
  menu?: AppHeaderMenuItem[];
  menuPlacement?: 'leading' | 'trailing';
  showDefaultMenu?: boolean;
  menuIndicator?: boolean;
}) {
  const { colors } = useTheme();
  const pathname = usePathname();
  const routeKind = routeKindForPath(pathname);
  const globalMenu = useAppMenu();
  const [menuVisible, setMenuVisible] = useState(false);
  const showBackControl = showBack || routeKind === 'stack';
  const hasExplicitRightContent = rightActions.length > 0 || menu !== undefined;
  const normalizedPathname = pathname.split('?')[0]?.replace(/^\/+|\/+$/g, '') ?? '';
  const isHomeRoute = normalizedPathname === '' || normalizedPathname === '(tabs)' || normalizedPathname === '(tabs)/index';
  const defaultMenu = !hasExplicitRightContent && showDefaultMenu !== false && isHomeRoute ? globalMenu : undefined;
  const visibleMenu = menu ?? defaultMenu;
  const constrainTitle = rightActions.length + (visibleMenu ? 1 : 0) > 1;
  const menuItems = visibleMenu?.map((item) => ({
    ...item,
    onPress: item.onPress,
  }));
  const menuControl = visibleMenu ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="More options"
      onPress={() => setMenuVisible(true)}
      style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <AppText weight="bold" style={styles.ellipsis}>⋯</AppText>
      {menuIndicator ? <View testID="header-menu-indicator" style={[styles.actionIndicator, { backgroundColor: colors.primary }]} /> : null}
    </Pressable>
  ) : null;

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace(fallbackHref);
  }

  useEffect(() => {
    if (!showBackControl) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) router.back();
      else router.replace(fallbackHref);
      return true;
    });
    return () => subscription.remove();
  }, [fallbackHref, showBackControl]);

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {showBackControl ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            onPress={goBack}
            style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Feather name="chevron-left" size={24} color={colors.text1} />
          </Pressable>
        ) : null}
        <View style={styles.titleBlock}>
          <AppText
            weight={titleWeight}
            style={[typography.h1, titleStyle]}
            numberOfLines={constrainTitle ? 1 : 2}
            ellipsizeMode={constrainTitle ? 'tail' : undefined}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText
              weight={subtitleWeight}
              style={[typography.meta, { color: colors.text3 }, subtitleStyle]}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        <View style={styles.actions}>
          {menuPlacement === 'leading' ? menuControl : null}
          {rightActions.map((action) => (
            <Pressable
              key={action.label}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              accessibilityState={{
                disabled: action.disabled,
                ...(action.expanded === undefined ? {} : { expanded: action.expanded }),
              }}
              disabled={action.disabled}
              onPress={action.onPress}
              style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.border }, action.disabled && styles.disabled]}>
              {action.iconFamily === 'material-community' ? (
                <MaterialCommunityIcons name={action.icon} size={18} color={action.destructive ? colors.err : colors.primary} />
              ) : (
                <Feather name={action.icon} size={20} color={action.destructive ? colors.err : colors.primary} />
              )}
              {action.showIndicator ? <View testID="header-action-indicator" style={[styles.actionIndicator, { backgroundColor: colors.primary }]} /> : null}
            </Pressable>
          ))}
          {menuPlacement !== 'leading' ? menuControl : null}
        </View>
      </View>
      {menuItems ? <HeaderMenu visible={menuVisible} items={menuItems} onClose={() => setMenuVisible(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 8 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleBlock: { flex: 1, minWidth: 0 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconButton: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  ellipsis: { fontSize: 25, lineHeight: 30, marginTop: 7 },
  actionIndicator: { position: 'absolute', top: 7, right: 7, width: 6, height: 6, borderRadius: 3 },
  disabled: { opacity: 0.45 },
});
