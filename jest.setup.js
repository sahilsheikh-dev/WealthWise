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

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(async () => ({ type: 'cancelled', data: null })),
    getTokens: jest.fn(async () => ({ accessToken: 'mock-token', idToken: null })),
    clearCachedAccessToken: jest.fn(async () => undefined),
    revokeAccess: jest.fn(async () => undefined),
    signOut: jest.fn(async () => undefined),
  },
  isErrorWithCode: jest.fn(() => false),
  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
    PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
  },
}));
