import { router } from 'expo-router';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import HomeScreen from '../../../app/(tabs)';
import SettingsScreen from '../../../app/settings';
import { emptyAppData } from '../../domain/actions';
import { notificationListenerAdapter } from '../../lib/notificationListener';
import {
  getTransactionDetectionStatus,
  type TransactionDetectionStatusInfo,
} from '../../lib/transactionDetectionStatus';

const mockData = {
  ...emptyAppData('2026-10-10'),
  settings: { ...emptyAppData('2026-10-10').settings, name: 'Demo' },
};
const mockActions = {
  clearDue: jest.fn(),
  clearDuesThrough: jest.fn(),
  undoClearDue: jest.fn(),
  undoClearDuesThrough: jest.fn(),
  saveAndApplyBudgetPlan: jest.fn(),
  restoreBudgetPlanAndMonth: jest.fn(),
  markPaid: jest.fn(),
  updateSettings: jest.fn(),
};
const mockMenuPress = jest.fn();
let mockMenuItems: {
  label: string;
  description?: string;
  icon: 'download' | 'calendar' | 'lock' | 'user' | 'sliders' | 'info' | 'trash-2' | 'database';
  destructive?: boolean;
  onPress: () => void;
  selection?: {
    title: string;
    message: string;
    choices: readonly { id: string; label: string; destructive?: boolean }[];
    onSelect: (id: string) => void;
  };
}[] = [
  { label: 'Backup and restore', icon: 'download' as const, onPress: mockMenuPress },
  { label: 'Reminders', icon: 'calendar' as const, onPress: mockMenuPress },
  { label: 'Security', icon: 'lock' as const, onPress: mockMenuPress },
  { label: 'Theme', description: 'Current theme: Light', icon: 'sliders' as const, onPress: mockMenuPress },
  { label: 'About', icon: 'info' as const, onPress: mockMenuPress },
  { label: 'Erase all data', icon: 'trash-2' as const, destructive: true, onPress: mockMenuPress },
];
let mockDetectionEnabled = false;
let mockStatus: TransactionDetectionStatusInfo = getTransactionDetectionStatus({
  supported: true,
  enabled: false,
  listenerGranted: false,
  notificationPermission: 'denied',
  pendingDraftCount: 0,
});
const mockUpdateMeta = jest.fn(async (_patch: unknown) => ({}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useIsFocused: () => true,
  usePathname: () => '/settings',
}));
jest.mock('react-native-safe-area-context', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    SafeAreaView: ({ children, ...props }: { children?: React.ReactNode; [key: string]: unknown }) =>
      ReactModule.createElement('SafeAreaView', props, children),
  };
});
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {} }));
jest.mock('../../data/useAppData', () => ({
  useAppData: () => mockData,
  useAppActions: () => mockActions,
}));
jest.mock('../../data/store', () => ({
  useAppStore: Object.assign(
    (selector: (state: { data: typeof mockData; devActions: undefined }) => unknown) =>
      selector({ data: mockData, devActions: undefined }),
    { getState: () => ({ lastError: null }) },
  ),
  metaStore: {
    getMeta: async () => ({
      transactionDetection: {
        enabled: mockDetectionEnabled,
        allowedPackages: [],
        pendingDrafts: [],
        recentFingerprints: [],
      },
    }),
    updateMeta: (patch: unknown) => mockUpdateMeta(patch),
    subscribe: () => () => undefined,
  },
}));
jest.mock('../../data/metaStore', () => {
  const actual = jest.requireActual('../../data/metaStore');
  return {
    ...actual,
    createMetaStore: () => ({ getMeta: async () => ({}), updateMeta: async () => ({}) }),
  };
});
jest.mock('../../components/useAppMenu', () => ({
  useAppMenu: () => mockMenuItems,
}));
jest.mock('../../lib/confirm', () => ({ choiceAsync: async () => null, confirmAsync: async () => true }));
jest.mock('../../lib/clock', () => ({ currentHour: () => 9, todayISO: () => '2026-10-10' }));
jest.mock('../../lib/transactionDetectionStatus', () => {
  const actual = jest.requireActual('../../lib/transactionDetectionStatus');
  return {
    ...actual,
    loadTransactionDetectionStatus: jest.fn(async () => mockStatus),
  };
});
jest.mock('../../theme/useTheme', () => ({
  useTheme: () => {
    const { themes } = jest.requireActual('../../theme/themes');
    return {
      colors: themes.light.colors,
      isDark: themes.light.isDark,
      themeId: 'light',
      setThemeId: jest.fn(),
    };
  },
}));

describe('Settings screen and Home gear entry point', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDetectionEnabled = false;
    mockMenuItems = [
      { label: 'Backup and restore', icon: 'download', onPress: mockMenuPress },
      { label: 'Reminders', icon: 'calendar', onPress: mockMenuPress },
      { label: 'Security', icon: 'lock', onPress: mockMenuPress },
      { label: 'Theme', description: 'Current theme: Light', icon: 'sliders', onPress: mockMenuPress },
      { label: 'About', icon: 'info', onPress: mockMenuPress },
      { label: 'Erase all data', icon: 'trash-2', destructive: true, onPress: mockMenuPress },
    ];
  });

  it('replaces Home three-dot menu with a Settings gear button that opens /settings', async () => {
    mockStatus = getTransactionDetectionStatus({
      supported: true,
      enabled: false,
      listenerGranted: false,
      notificationPermission: 'denied',
      pendingDraftCount: 0,
    });
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<HomeScreen />);
    });
    expect(tree.root.findAllByProps({ accessibilityLabel: 'More options' })).toHaveLength(0);
    const gear = tree.root.findByProps({ accessibilityLabel: 'Settings' });
    await act(async () => {
      gear.props.onPress();
    });
    expect(router.push).toHaveBeenCalledWith('/settings');
  }, 15000);

  it('renders all useAppMenu items (including dev items when present) in Settings', async () => {
    mockMenuItems.push({ label: 'Load demo data (6 months)', icon: 'database', onPress: mockMenuPress });
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<SettingsScreen />);
    });
    for (const label of [
      'Backup and restore',
      'Reminders',
      'Security',
      'Theme, Current theme: Light',
      'About',
      'Load demo data (6 months)',
      'Erase all data',
    ]) {
      const row = tree.root.findByProps({ accessibilityLabel: label });
      await act(async () => {
        row.props.onPress();
      });
    }
    expect(mockMenuPress).toHaveBeenCalledTimes(7);
    expect(JSON.stringify(tree.toJSON())).not.toContain('Data & developer actions');
  });

  it('opens the stress-tier selection dialog when tapping Load stress data in Settings', async () => {
    const onSelect = jest.fn();
    mockMenuItems.push({
      label: 'Load stress data (50y/100y/126y/dense)',
      icon: 'database',
      destructive: true,
      onPress: jest.fn(),
      selection: {
        title: 'Load stress data?',
        message: 'Replace local app data with a deterministic long-history fixture.',
        choices: [
          { id: '50', label: '50 years', destructive: true },
          { id: '100', label: '100 years', destructive: true },
        ],
        onSelect,
      },
    });
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<SettingsScreen />);
    });
    const stressRow = tree.root.findByProps({ accessibilityLabel: 'Load stress data (50y/100y/126y/dense)' });
    await act(async () => {
      stressRow.props.onPress();
    });
    const modal = tree.root.findByProps({ testID: 'header-menu-selection-modal' });
    expect(modal.props.visible).toBe(true);
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: '50 years' }).props.onPress();
    });
    expect(onSelect).toHaveBeenCalledWith('50');
    expect(tree.root.findByProps({ testID: 'header-menu-selection-modal' }).props.visible).toBe(false);
  });

  it('shows the name directly, keeps Profile options in order, and saves inline via top-right checkmark', async () => {
    const supportedSpy = jest.spyOn(notificationListenerAdapter, 'isSupported').mockReturnValue(true);
    mockData.settings = { ...mockData.settings, name: 'Asha', monthlySalary: 75000 };
    mockStatus = getTransactionDetectionStatus({
      supported: true,
      enabled: false,
      listenerGranted: false,
      notificationPermission: 'denied',
      pendingDraftCount: 0,
    });
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<SettingsScreen />);
    });
    const rendered = JSON.stringify(tree.toJSON());
    expect(rendered).not.toContain('"children":["Profile"]');
    expect(rendered).not.toContain('"children":["Name"]');
    expect(rendered).not.toContain('"children":["Transaction detection"]');
    expect(rendered).not.toContain('Preferences & tools');
    expect(rendered).not.toContain('"children":["Edit profile"]');
    expect(rendered).not.toContain('Monthly income');
    expect(rendered).not.toContain('Monthly take-home income');
    expect(tree.root.findAllByProps({ testID: 'settings-profile-income' })).toHaveLength(0);
    const nameInput = tree.root.findByProps({ testID: 'settings-profile-name' });
    expect(nameInput.props.value).toBe('Asha');
    expect(nameInput.props.editable).toBe(false);

    const optionPositions = [
      'Asha',
      'Automatically detect transactions',
      'Backup and restore',
      'Reminders',
      'Security',
      'Theme, Current theme: Light',
      'About',
    ].map((text) => rendered.indexOf(text));
    expect(optionPositions.every((position) => position >= 0)).toBe(true);
    expect(optionPositions).toEqual([...optionPositions].sort((a, b) => a - b));

    const detectionOption = tree.root.findByProps({ accessibilityLabel: 'Automatically detect transactions' });
    const backupOption = tree.root.findByProps({ accessibilityLabel: 'Backup and restore' });
    const eraseOption = tree.root.findByProps({ accessibilityLabel: 'Erase all data' });
    expect(backupOption.parent).not.toBe(eraseOption.parent);
    await act(async () => {
      detectionOption.props.onPress();
    });
    expect(router.push).toHaveBeenCalledWith('/transaction-detection');
    expect(detectionOption.props.accessibilityRole).toBe('button');

    const editProfileIcon = tree.root.findByProps({ icon: 'edit-2', label: 'Edit profile' });
    expect(editProfileIcon).toBeTruthy();
    await act(async () => {
      editProfileIcon.props.onPress();
    });
    const editingNameInput = tree.root.findByProps({ testID: 'settings-profile-name' });
    expect(editingNameInput.props.editable).toBe(true);
    expect(editingNameInput.props.accessibilityLabel).toBe('Your name');
    expect(JSON.stringify(tree.toJSON())).not.toContain('"children":["Name"]');
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Monthly take-home income' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Cancel profile edit' })).toHaveLength(0);
    expect(JSON.stringify(tree.toJSON())).not.toContain('"children":["Save"]');
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Your name' }).props.onChangeText('  Asha Rao  ');
    });
    const saveCheckIcon = tree.root.findByProps({ icon: 'check', label: 'Save profile' });
    expect(saveCheckIcon).toBeTruthy();
    await act(async () => {
      saveCheckIcon.props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockActions.updateSettings).toHaveBeenCalledWith({ name: 'Asha Rao', monthlySalary: 75000 });
    supportedSpy.mockRestore();
  });

  it('shows Enter name when no profile name is set', async () => {
    mockData.settings = { ...mockData.settings, name: '  ' };
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<SettingsScreen />);
    });
    const nameInput = tree.root.findByProps({ testID: 'settings-profile-name' });
    expect(nameInput.props.value).toBe('  ');
    expect(nameInput.props.placeholder).toBe('Enter name');
    expect(nameInput.props.editable).toBe(false);
  });

  it('keeps the name input editable and preserves validation when saving an empty name', async () => {
    mockData.settings = { ...mockData.settings, name: 'Asha' };
    mockActions.updateSettings.mockClear();
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<SettingsScreen />);
    });
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Edit profile' }).props.onPress();
    });
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Your name' }).props.onChangeText(' ');
    });
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Save profile' }).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockActions.updateSettings).not.toHaveBeenCalled();
    expect(tree.root.findByProps({ accessibilityLabel: 'Your name' }).props.editable).toBe(true);
  });

  it('keeps transaction detection as a navigation-only Profile option without status/count hints', async () => {
    const supportedSpy = jest.spyOn(notificationListenerAdapter, 'isSupported').mockReturnValue(true);
    mockStatus = getTransactionDetectionStatus({
      supported: true,
      enabled: true,
      listenerGranted: true,
      notificationPermission: 'granted',
      pendingDraftCount: 1,
    });
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<SettingsScreen />);
    });

    const rendered = JSON.stringify(tree.toJSON());
    const row = tree.root.findByProps({ accessibilityLabel: 'Automatically detect transactions' });
    expect(row.props.accessibilityRole).toBe('button');
    expect(row.props.onValueChange).toBeUndefined();
    expect(rendered).not.toContain('Status: Enabled');
    expect(rendered).not.toContain('detected transaction draft ready to review');
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Manage transaction detection' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'settings-detection-status' })).toHaveLength(0);

    await act(async () => {
      row.props.onPress();
    });
    expect(router.push).toHaveBeenCalledWith('/transaction-detection');

    supportedSpy.mockReturnValue(false);
    await act(async () => {
      tree = TestRenderer.create(<SettingsScreen />);
    });
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Automatically detect transactions' })).toHaveLength(0);
    supportedSpy.mockRestore();
  });

  it('keeps Settings profile and Settings screen controls vertically spaced', () => {
    const settings = readFileSync(join(process.cwd(), 'app/settings.tsx'), 'utf8');
    const security = readFileSync(join(process.cwd(), 'app/security.tsx'), 'utf8');
    const backup = readFileSync(join(process.cwd(), 'app/backup.tsx'), 'utf8');
    const switchRow = readFileSync(join(process.cwd(), 'src/components/form/SwitchRow.tsx'), 'utf8');

    expect(settings).toContain('testID="settings-profile-summary"');
    expect(settings).toContain('alignItems: \'center\'');
    expect(security).toContain('testID="security-lock-delay"');
    expect(security).toContain('marginVertical: 12');
    expect(backup).toContain('testID="backup-export-button"');
    expect(backup).toContain('testID="backup-import-button"');
    expect(backup).toContain('marginTop: 12');
    expect(switchRow).toContain('alignItems: \'center\'');
    expect(switchRow).toContain('testID="switch-row-control"');
    expect(switchRow).toContain('textAlignVertical: \'center\'');
  });

  it('does not render a redundant Google Sheets sync row alongside Backup and restore', async () => {
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<SettingsScreen />);
    });
    const rendered = JSON.stringify(tree.toJSON());
    expect(rendered).toContain('Backup and restore');
    expect(rendered).not.toContain('Google Sheets sync');
  });

  it('renders the opt-in Quick-add notification and Shake to add transaction toggles in Settings (off by default)', async () => {
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<SettingsScreen />);
    });
    const notificationToggle = tree.root.findByProps({ label: 'Quick-add notification' });
    expect(notificationToggle.props.value).toBe(false);
    const shakeToggle = tree.root.findByProps({ label: 'Shake to add transaction' });
    expect(shakeToggle.props.value).toBe(false);
    const rendered = JSON.stringify(tree.toJSON());
    expect(rendered).not.toContain('Keep a notification shortcut to open the transaction form.');
    expect(rendered).not.toContain('Shake your phone while the app is open to add a transaction.');
  });

  it('omits Default quick-add type under Shake to add transaction and opens the external & lock-screen shortcuts guide (P34-D-R1)', async () => {
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<SettingsScreen />);
    });

    const initialRendered = JSON.stringify(tree.toJSON());
    expect(initialRendered).not.toContain('Default quick-add type');
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Income' })).toHaveLength(0);

    const guideRow = tree.root.findByProps({
      accessibilityLabel: 'External & lock-screen shortcuts, Quick Settings tile, Action Button, Back Tap & URL',
    });
    await act(async () => {
      guideRow.props.onPress();
    });
    const rendered = JSON.stringify(tree.toJSON());
    expect(rendered).toContain('Android Quick Settings');
    expect(rendered).toContain('iOS Action Button, Back Tap');
    expect(rendered).toContain('wealthwise://quick-capture?type=expense');
    expect(rendered).not.toContain('Hardware Buttons');
    expect(rendered).not.toContain('volume or power button');
  });
});
