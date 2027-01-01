import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import { OptionalDateField } from '../OptionalDateField';
import { TimeField, formatTime24To12 } from '../TimeField';

let mockPlatformOS: 'ios' | 'android' = 'ios';

jest.mock('@expo/vector-icons', () => ({ Feather: () => null }));
jest.mock('@react-native-community/datetimepicker', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    __esModule: true,
    default: (props: Record<string, unknown>) => ReactModule.createElement('datetimepicker', props),
  };
});
jest.mock('react-native', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  const node = (name: string) => ({ children, ...props }: { children?: React.ReactNode; [key: string]: unknown }) =>
    ReactModule.createElement(name, props, children);
  return {
    Modal: ({ visible, children }: { visible: boolean; children?: React.ReactNode }) =>
      (visible ? ReactModule.createElement('modal', null, children) : null),
    Platform: {
      get OS() {
        return mockPlatformOS;
      },
    },
    Pressable: node('pressable'),
    StyleSheet: { create: (styles: object) => styles, hairlineWidth: 1 },
    Text: node('text'),
    View: node('view'),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: React.PropsWithChildren) => children,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../../theme/useTheme', () => ({
  useTheme: () => ({
    colors: {
      primary: 'blue',
      primaryDim: 'lightblue',
      err: 'red',
      text1: 'black',
      text2: 'gray',
      text3: 'darkgray',
      surface: 'white',
      border: 'gray',
    },
  }),
}));

describe('OptionalDateField', () => {
  beforeEach(() => {
    mockPlatformOS = 'ios';
  });

  it('picks past and future dates without date restrictions and clears when non-empty', () => {
    const onChange = jest.fn();
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <OptionalDateField
          label="Maturity date"
          accessibilityLabel="Maturity date"
          value=""
          fallbackDate="2026-12-18"
          onChange={onChange}
        />,
      );
    });
    if (!renderer) throw new Error('OptionalDateField renderer missing.');

    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Clear maturity date' })).toHaveLength(0);
    act(() => {
      renderer?.root.findAll((n) => String(n.type) === 'pressable' && n.props.accessibilityLabel === 'Maturity date')[0]?.props.onPress();
    });

    const picker = renderer.root.findAll((n) => String(n.type) === 'datetimepicker')[0];
    if (!picker) throw new Error('datetimepicker missing');
    expect(picker.props.minimumDate).toBeUndefined();
    expect(picker.props.maximumDate).toBeUndefined();

    act(() => {
      picker.props.onChange({ type: 'set' }, new Date(2035, 4, 15));
    });
    expect(onChange).toHaveBeenCalledWith('2035-05-15');

    act(() => {
      renderer?.update(
        <OptionalDateField
          label="Maturity date"
          accessibilityLabel="Maturity date"
          value="2035-05-15"
          fallbackDate="2026-12-18"
          onChange={onChange}
        />,
      );
    });
    const clearBtn = renderer.root.findByProps({ accessibilityLabel: 'Clear maturity date' });
    act(() => clearBtn.props.onPress());
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('works on Android dialog mode', () => {
    mockPlatformOS = 'android';
    const onChange = jest.fn();
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <OptionalDateField
          label="Due date"
          accessibilityLabel="Due date"
          value=""
          fallbackDate="2026-12-18"
          onChange={onChange}
        />,
      );
    });
    if (!renderer) throw new Error('OptionalDateField renderer missing.');
    act(() => {
      renderer?.root.findAll((n) => String(n.type) === 'pressable' && n.props.accessibilityLabel === 'Due date')[0]?.props.onPress();
    });
    const picker = renderer.root.findAll((n) => String(n.type) === 'datetimepicker')[0];
    if (!picker) throw new Error('datetimepicker missing');
    act(() => {
      picker.props.onChange({ type: 'set' }, new Date(2020, 0, 5));
    });
    expect(onChange).toHaveBeenCalledWith('2020-01-05');
  });
});

describe('TimeField', () => {
  beforeEach(() => {
    mockPlatformOS = 'ios';
  });

  it('formats 24h time and emits HH:mm from native time picker on iOS and Android', () => {
    expect(formatTime24To12('09:00')).toBe('9:00 AM');
    expect(formatTime24To12('21:30')).toBe('9:30 PM');

    const onChange = jest.fn();
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <TimeField
          label="Reminder time"
          accessibilityLabel="Choose reminder time"
          value="09:00"
          onChange={onChange}
        />,
      );
    });
    if (!renderer) throw new Error('TimeField renderer missing.');

    act(() => {
      renderer?.root.findAll((n) => String(n.type) === 'pressable' && n.props.accessibilityLabel === 'Choose reminder time')[0]?.props.onPress();
    });
    const picker = renderer.root.findAll((n) => String(n.type) === 'datetimepicker')[0];
    if (!picker) throw new Error('datetimepicker missing');
    expect(picker.props.mode).toBe('time');
    act(() => {
      picker.props.onChange({ type: 'set' }, new Date(2000, 0, 1, 18, 45));
    });
    expect(onChange).toHaveBeenCalledWith('18:45');
    act(() => {
      renderer?.root.findByProps({ accessibilityLabel: 'Done selecting time' }).props.onPress();
    });

    mockPlatformOS = 'android';
    act(() => {
      renderer?.root.findAll((n) => String(n.type) === 'pressable' && n.props.accessibilityLabel === 'Choose reminder time')[0]?.props.onPress();
    });
    const androidPicker = renderer.root.findAll((n) => String(n.type) === 'datetimepicker')[0];
    if (!androidPicker) throw new Error('android datetimepicker missing');
    act(() => {
      androidPicker.props.onChange({ type: 'set' }, new Date(2000, 0, 1, 7, 15));
    });
    expect(onChange).toHaveBeenCalledWith('07:15');
  });
});
