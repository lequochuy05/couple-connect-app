import fs from 'node:fs';
import path from 'node:path';
import type { ExpoConfig, ConfigContext } from 'expo/config';

const rootGoogleServicesPath = path.resolve(__dirname, 'google-services.json');

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Couple Connect',
  slug: 'couple-connect',
  version: '0.3.7',
  scheme: 'coupleconnect',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  splash: {
    image: './assets/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#fdf8fa',
  },
  android: {
    package: 'com.coupleconnect.app',
    versionCode: 10,
    ...(fs.existsSync(rootGoogleServicesPath) ? { googleServicesFile: './google-services.json' } : {}),
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#f9a8c4',
    },
    permissions: [
      'INTERNET',
      'ACCESS_NETWORK_STATE',
      'RECEIVE_BOOT_COMPLETED',
      'POST_NOTIFICATIONS',
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
      'ACCESS_BACKGROUND_LOCATION',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_LOCATION',
      'FOREGROUND_SERVICE_REMOTE_MESSAGING',
      'USE_FULL_SCREEN_INTENT',
      'WAKE_LOCK',
      'VIBRATE',
      'REQUEST_INSTALL_PACKAGES',
      'android.permission.PACKAGE_USAGE_STATS',
    ],
    config: {
      googleMaps: {
        apiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '',
      },
    },
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-secure-store',
    [
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 26,
          compileSdkVersion: 35,
          targetSdkVersion: 35,
          kotlinVersion: '1.9.25',
        },
      },
    ],
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission:
          'Allow Couple Connect to share your location with your connected partner when sharing is enabled.',
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    [
      'expo-notifications',
      {
        color: '#db2777',
        sounds: ['./assets/sounds/di_ngu.m4a', './assets/sounds/thuc_day.m4a'],
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
});
