import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';

import { IconButton, TEXT_ACTIONS_ALLOWED } from '../IconButton';

jest.mock('@expo/vector-icons', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return { Feather: (props: Record<string, unknown>) => ReactModule.createElement('feather', props) };
});
jest.mock('../../theme/useTheme', () => ({
  useTheme: () => ({
    colors: jest.requireActual('../../theme/themes').themes.light.colors,
  }),
}));

describe('IconButton', () => {
  it.each(['default', 'primary', 'destructive'] as const)('has an accessible label and 44pt target for %s', (variant) => {
    const onPress = jest.fn();
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <IconButton icon="plus" label="Add record" onPress={onPress} variant={variant} />,
      );
    });
    if (!renderer) throw new Error('IconButton did not render.');
    const button = renderer.root.findByProps({ accessibilityRole: 'button' });
    expect(button.props.accessibilityLabel).toBe('Add record');
    expect(button.props.accessibilityLabel.trim()).not.toBe('');
    const style = StyleSheet.flatten(button.props.style({ pressed: false }));
    expect(style.width).toBeGreaterThanOrEqual(44);
    expect(style.height).toBeGreaterThanOrEqual(44);
    act(() => button.props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('uses the circular 44pt control with a grey 18pt icon by default', () => {
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <IconButton icon="check" label="Mark due as paid" onPress={jest.fn()} />,
      );
    });
    if (!renderer) throw new Error('IconButton did not render.');
    const button = renderer.root.findByProps({ accessibilityRole: 'button' });
    const style = StyleSheet.flatten(button.props.style({ pressed: false }));
    const icon = renderer.root.find((node) => node.props.name === 'check');

    expect(style).toMatchObject({
      width: 44,
      height: 44,
      borderRadius: 22,
    });
    expect(icon.props).toMatchObject({
      name: 'check',
      size: 18,
      color: jest.requireActual('../../theme/themes').themes.light.colors.text2,
    });
  });

  it('styles primary IconButton with primaryDim background and primary icon color', () => {
    const lightColors = jest.requireActual('../../theme/themes').themes.light.colors;
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <IconButton icon="check" label="Save record" onPress={jest.fn()} variant="primary" />,
      );
    });
    if (!renderer) throw new Error('IconButton did not render.');
    const button = renderer.root.findByProps({ accessibilityRole: 'button' });
    const style = StyleSheet.flatten(button.props.style({ pressed: false }));
    const icon = renderer.root.find((node) => node.props.name === 'check');

    expect(style).toMatchObject({
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: lightColors.primaryDim,
    });
    expect(icon.props.color).toBe(lightColors.primary);
  });

  it('sets the disabled state and supports hints', () => {
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <IconButton icon="trash-2" label="Delete record" onPress={jest.fn()} disabled hint="Cannot delete" />,
      );
    });
    if (!renderer) throw new Error('IconButton did not render.');
    const button = renderer.root.findByProps({ accessibilityRole: 'button' });
    expect(button.props.accessibilityState).toEqual({ disabled: true });
    expect(button.props.accessibilityHint).toBe('Cannot delete');
    expect(button.props.disabled).toBe(true);
  });

  it('exports the approved text-action allow-list', () => {
    expect(TEXT_ACTIONS_ALLOWED).toEqual(expect.arrayContaining([
      'Deposit', 'Withdraw', 'Pay EMI', 'Entries', 'Schedule', 'Payments',
      'Confirm', 'Save', 'Continue', 'Skip for now', 'Cancel', 'Try again', 'Go to Home',
      'Start fresh', 'Export', 'Import', 'Undo import', 'Share', 'Create N transactions',
      'Use calculated EMI', 'Send test notification',
    ]));
  });
});
