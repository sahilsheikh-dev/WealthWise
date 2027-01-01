globalThis.expo = globalThis.expo ?? {};
if (!globalThis.expo.modules) {
  Object.defineProperty(globalThis.expo, 'modules', {
    value: {},
    configurable: true,
    writable: true,
  });
}
if (!globalThis.expo.modules.ExpoModulesCoreJSLogger) {
  Object.defineProperty(globalThis.expo.modules, 'ExpoModulesCoreJSLogger', {
    value: { addListener: jest.fn() },
    configurable: true,
    writable: true,
  });
}


jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
}));
if (globalThis.expo?.modules) {
  globalThis.expo.modules.ExpoClipboard = {};
}

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(async () => ({ type: 'success', data: { user: { email: 'user@example.com' } } })),
    getTokens: jest.fn(async () => ({ accessToken: 'mock-access-token', idToken: 'mock-id-token' })),
    clearCachedAccessToken: jest.fn(async () => undefined),
    signOut: jest.fn(async () => undefined),
  },
  isErrorWithCode: jest.fn(() => false),
  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
    IN_PROGRESS: 'IN_PROGRESS',
    PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
    SIGN_IN_REQUIRED: 'SIGN_IN_REQUIRED',
  },
}));

jest.mock('expo-quick-actions', () => ({
  initial: undefined,
  maxCount: 4,
  setItems: jest.fn(async () => undefined),
  isSupported: jest.fn(async () => true),
  addListener: jest.fn(() => ({ remove: jest.fn() })),
}));

jest.mock('expo-sensors', () => ({
  Accelerometer: {
    setUpdateInterval: jest.fn(),
    isAvailableAsync: jest.fn(async () => true),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));
