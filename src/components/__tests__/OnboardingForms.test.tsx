import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import FirstLoginSetupScreen from '../../../app/first-login-setup';
import OnboardingScreen from '../../../app/onboarding';
import { emptyAppData } from '../../domain/actions';
import { createBackup } from '../../domain/backup';
import { assertNoVerbText } from '../testUtils/assertNoVerbText';

jest.mock('@expo/vector-icons', () => ({ Feather: () => null }));

const mockCompleteOnboarding = jest.fn();
const mockUpdateSettings = jest.fn();
const mockReplaceAllData = jest.fn(async (_data: unknown) => ({ ok: true as const }));
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockSetFirstLoginSetupPending = jest.fn();
const mockGetDocumentAsync = jest.fn();
const mockFileText = jest.fn();

const mockSettings = { name: 'Demo', theme: 'system' as const, monthlySalary: null, onboarded: true };

jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
    back: (...args: unknown[]) => mockBack(...args),
  },
}));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: jest.fn(async (_alg: string, val: string) => `sha256:${val.length}`),
}));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: (...args: unknown[]) => mockGetDocumentAsync(...args),
}));
jest.mock('expo-file-system', () => ({
  File: jest.fn(() => ({ text: (...args: unknown[]) => mockFileText(...args) })),
}));
jest.mock('../../components/ScreenErrorBoundary', () => ({ ScreenErrorBoundary: () => null }));
jest.mock('../../components/AppHeader', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    AppHeader: ({ title }: { title: string }) => ReactModule.createElement('header', null, title),
  };
});
jest.mock('../../data/uiStore', () => ({
  useUIStore: {
    getState: () => ({
      setFirstLoginSetupPending: (...args: unknown[]) => mockSetFirstLoginSetupPending(...args),
    }),
  },
}));
jest.mock('../../data/useAppData', () => ({
  useAppData: () => ({
    ...(jest.requireActual('../../domain/actions') as typeof import('../../domain/actions')).emptyAppData('2026-11-28'),
    settings: mockSettings,
  }),
  useAppActions: () => ({
    completeOnboarding: (...args: unknown[]) => mockCompleteOnboarding(...args),
    updateSettings: (...args: unknown[]) => mockUpdateSettings(...args),
    replaceAllData: (data: unknown) => mockReplaceAllData(data),
  }),
}));
jest.mock('../../data/store', () => {
  const useAppStore = (selector: (state: { data: { settings: typeof mockSettings } }) => unknown) =>
    selector({ data: { settings: mockSettings } });
  useAppStore.getState = () => ({ lastError: null });
  return { useAppStore };
});
jest.mock('../../lib/confirm', () => ({ confirmAsync: async () => true }));
jest.mock('../../theme/useTheme', () => ({
  useTheme: () => {
    const { themes } = jest.requireActual('../../theme/themes');
    return { colors: themes.light.colors, themeId: 'light', resolvedId: 'light', isDark: false, statusBar: 'dark' };
  },
}));
jest.mock('../../components/BrandMark', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return { BrandMark: () => ReactModule.createElement('brandmark') };
});
jest.mock('../../components/form/FormScreen', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    FormScreen: ({ title, children, footer }: { title: string; children: React.ReactNode; footer: React.ReactNode }) =>
      ReactModule.createElement('form', null,
        ReactModule.createElement('text', null, title),
        children,
        footer,
      ),
  };
});
jest.mock('../../components/form/TextField', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return { TextField: (props: Record<string, unknown>) => ReactModule.createElement('input', props) };
});
jest.mock('../../components/ui', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  const node = (type: string) => ({ children, ...props }: { children?: React.ReactNode; [key: string]: unknown }) =>
    ReactModule.createElement(type, props, children);
  const Button = ({ label, ...props }: { label: string; [key: string]: unknown }) =>
    ReactModule.createElement('button', { ...props, accessibilityLabel: label }, label);
  return {
    AppText: node('text'),
    Button,
    Card: node('card'),
    Screen: node('screen'),
    SectionTitle: node('sectiontitle'),
  };
});
jest.mock('react-native', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    BackHandler: { addEventListener: () => ({ remove: jest.fn() }), exitApp: jest.fn() },
    Pressable: ({ children, ...props }: { children?: React.ReactNode; [key: string]: unknown }) =>
      ReactModule.createElement('pressable', props, children),
    ScrollView: ({ children, ...props }: { children?: React.ReactNode; [key: string]: unknown }) =>
      ReactModule.createElement('scrollview', props, children),
    StyleSheet: { create: (styles: object) => styles },
    TextInput: (props: Record<string, unknown>) => ReactModule.createElement('textinput', props),
    View: ({ children, ...props }: { children?: React.ReactNode; [key: string]: unknown }) =>
      ReactModule.createElement('view', props, children),
  };
});

function renderScreen(screen: React.ReactElement) {
  let renderer: TestRenderer.ReactTestRenderer | undefined;
  act(() => { renderer = TestRenderer.create(screen); });
  if (!renderer) throw new Error('Form screen did not render.');
  return renderer;
}

describe('onboarding form and first-login setup (P45-C)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('collects name only without income field and opens optional setup on Continue', async () => {
    const renderer = renderScreen(<OnboardingScreen />);
    assertNoVerbText(renderer.root);
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Monthly take-home income' })).toHaveLength(0);
    act(() => {
      renderer.root.findByProps({ accessibilityLabel: 'Your name' }).props.onChangeText(' Asha ');
    });
    const continueButton = renderer.root.findByProps({ accessibilityLabel: 'Continue' });
    await act(async () => { await continueButton.props.onPress(); });
    expect(mockSetFirstLoginSetupPending).toHaveBeenCalledWith(true);
    expect(mockCompleteOnboarding).toHaveBeenCalledWith({ name: 'Asha' });
  });

  it('shows validation for invalid required name and lets the user skip directly to Home', async () => {
    const renderer = renderScreen(<OnboardingScreen />);
    assertNoVerbText(renderer.root);
    const continueButton = renderer.root.findByProps({ accessibilityLabel: 'Continue' });
    await act(async () => { await continueButton.props.onPress(); });
    expect(mockCompleteOnboarding).not.toHaveBeenCalled();
    expect(renderer.root.findByProps({ accessibilityLabel: 'Your name' }).props.error).toBe('Enter your name');
    act(() => renderer.root.findByProps({ accessibilityLabel: 'Skip for now' }).props.onPress());
    expect(mockSetFirstLoginSetupPending).toHaveBeenCalledWith(false);
    expect(mockCompleteOnboarding).toHaveBeenCalledWith({ name: '' });
  });

  it('offers backup restore during onboarding and skips remaining setup on restore', async () => {
    const data = emptyAppData('2026-11-28');
    data.settings = { ...data.settings, name: 'Restored User', onboarded: false };
    const backupJson = await createBackup(data, {
      digest: async (val: string) => `sha256:${val.length}`,
      exportedAt: '2026-11-28T10:00:00Z',
    });
    mockGetDocumentAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///tmp/backup.json' }],
    });
    mockFileText.mockResolvedValueOnce(backupJson);

    const renderer = renderScreen(<OnboardingScreen />);
    const restoreBtn = renderer.root.findByProps({ accessibilityLabel: 'Restore from backup' });
    await act(async () => {
      await restoreBtn.props.onPress();
    });

    expect(mockSetFirstLoginSetupPending).toHaveBeenCalledWith(false);
    expect(mockReplaceAllData).toHaveBeenCalledWith(
      expect.objectContaining({
        settings: expect.objectContaining({ name: 'Restored User', onboarded: true }),
      }),
    );
  });

  it('renders skippable initial setup areas including Budget income and navigates to Home', () => {
    const renderer = renderScreen(<FirstLoginSetupScreen />);

    const budgetBtn = renderer.root.findByProps({ accessibilityLabel: 'Budget & monthly income' });
    const assetsBtn = renderer.root.findByProps({ accessibilityLabel: 'Assets' });
    const liabilitiesBtn = renderer.root.findByProps({ accessibilityLabel: 'Liabilities' });
    const goalsBtn = renderer.root.findByProps({ accessibilityLabel: 'Goals' });
    const insuranceBtn = renderer.root.findByProps({ accessibilityLabel: 'Insurance' });

    act(() => budgetBtn.props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/budget-income-form');
    act(() => assetsBtn.props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/investment-form');
    act(() => liabilitiesBtn.props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/liability-form');
    act(() => goalsBtn.props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/goal-form');
    act(() => insuranceBtn.props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/policy-form');

    act(() => renderer.root.findByProps({ accessibilityLabel: 'Skip remaining setup' }).props.onPress());
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
  });
});
