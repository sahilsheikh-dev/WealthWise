function deriveIosUrlScheme(iosClientId) {
  if (!iosClientId || typeof iosClientId !== 'string') return undefined;
  const trimmed = iosClientId.trim();
  const suffix = '.apps.googleusercontent.com';
  if (!trimmed.endsWith(suffix)) return undefined;
  const prefix = trimmed.slice(0, -suffix.length);
  return prefix ? `com.googleusercontent.apps.${prefix}` : undefined;
}

module.exports = ({ config }) => {
  const androidClientId = process.env.EXPO_PUBLIC_GOOGLE_SHEETS_ANDROID_CLIENT_ID?.trim() || undefined;
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_SHEETS_IOS_CLIENT_ID?.trim() || undefined;
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_SHEETS_WEB_CLIENT_ID?.trim() || undefined;
  const pickerApiKey = process.env.EXPO_PUBLIC_GOOGLE_PICKER_API_KEY?.trim() || undefined;
  const cloudProjectNumber = process.env.EXPO_PUBLIC_GOOGLE_CLOUD_PROJECT_NUMBER?.trim() || undefined;
  const iosUrlScheme =
    process.env.EXPO_PUBLIC_GOOGLE_SHEETS_IOS_URL_SCHEME?.trim()
    || deriveIosUrlScheme(iosClientId);

  const googleSignInPlugin = iosUrlScheme
    ? ['@react-native-google-signin/google-signin', { iosUrlScheme }]
    : '@react-native-google-signin/google-signin';

  const existingPlugins = Array.isArray(config.plugins) ? config.plugins : [];
  const filteredPlugins = existingPlugins.filter((entry) => {
    const name = Array.isArray(entry) ? entry[0] : entry;
    return name !== '@react-native-google-signin/google-signin';
  });

  return {
    ...config,
    plugins: [...filteredPlugins, googleSignInPlugin],
    extra: {
      ...(config.extra || {}),
      googleSheetsOAuth: {
        ...(androidClientId ? { androidClientId } : {}),
        ...(iosClientId ? { iosClientId } : {}),
        ...(webClientId ? { webClientId } : {}),
        ...(pickerApiKey ? { pickerApiKey } : {}),
        ...(cloudProjectNumber ? { cloudProjectNumber } : {}),
      },
    },
  };
};
