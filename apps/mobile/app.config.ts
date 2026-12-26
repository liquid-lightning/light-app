import 'tsx/cjs'
import type { ConfigContext, ExpoConfig } from '@expo/config'

import { appVersion, ClientEnv, Env } from './env'

export default ({ config }: ConfigContext): ExpoConfig => {
  if (!Env) throw new Error('Env is empty')

  // Plain-HTTP chain backends (a regtest Esplora on the LAN, a loopback custom
  // chain) are a development need; release environments keep ATS and Android's
  // cleartext block in force.
  const allowsPlainHttp = Env.APP_ENV === 'dev'

  return {
    ...config,
    name: Env.NAME,
    description: `${Env.NAME} Mobile App`,
    owner: Env.EXPO_ACCOUNT_OWNER,
    // `wc` makes the app a handler for WalletConnect pairing URIs.
    scheme: [Env.SCHEME, 'wc'],
    slug: Env.SLUG,
    // Digits only, as the stores require; build numbers come from EAS
    // (`appVersionSource: remote` in eas.json).
    version: appVersion,
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'automatic',
    updates: {
      fallbackToCacheTimeout: 0,
      url: `https://u.expo.dev/${Env.EAS_PROJECT_ID}`,
      // The channel is the environment, also for builds whose eas.json
      // profile names no channel (local `adhoc` builds).
      requestHeaders: {
        'expo-channel-name': Env.APP_ENV,
      },
    },
    runtimeVersion: {
      policy: 'fingerprint',
    },
    ios: {
      bundleIdentifier: Env.BUNDLE_ID,
      // The App Store never lets an app drop iPad once it shipped with it.
      supportsTablet: false,
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSCameraUsageDescription: 'Allow $(PRODUCT_NAME) to use the camera to scan QR codes.',
        // Never asked for: VisionCamera references the microphone, and Apple wants a text for that.
        NSMicrophoneUsageDescription: '$(PRODUCT_NAME) does not record sound.',
        ...(allowsPlainHttp && {
          NSAppTransportSecurity: { NSAllowsArbitraryLoads: true },
          NSLocalNetworkUsageDescription:
            'Allow $(PRODUCT_NAME) to reach blockchain backends on your local network.',
        }),
      },
    },
    android: {
      // The vault's key stays in this device's Keystore, so a restored backup could not open it.
      allowBackup: false,
      permissions: ['android.permission.CAMERA'],
      // Added by the template and libraries, used by nothing in the app.
      blockedPermissions: [
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.SYSTEM_ALERT_WINDOW',
      ],
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        monochromeImage: './assets/monochrome-icon.png',
        backgroundColor: '#101012',
      },
      package: Env.PACKAGE,
    },
    web: {
      favicon: './assets/favicon.png',
    },
    experiments: {
      typedRoutes: true,
      reactCompiler: true
    },
    plugins: [
      ['expo-router', { sitemap: false }],
      ['react-native-webgpu'],
      ['react-native-quick-crypto'],
      [
        'react-native-nano-icons',
        {
          // Compiles assets/icons/*.svg into one icon font at prebuild time.
          iconSets: [
            {
              inputDir: './assets/icons',
              fontFamily: 'app-icons',
              outputDir: './assets/nanoicons',
            },
          ],
        },
      ],
      ['expo-status-bar'],
      ['expo-localization'],
      ['expo-asset'],
      [
        'expo-font',
        {
          // Geist: the display face (DESIGN.md). File names match the PostScript
          // names, so `fontFamily: 'Geist-Medium'` resolves on iOS and Android.
          fonts: ['./assets/fonts/Geist-Medium.ttf', './assets/fonts/Geist-SemiBold.ttf'],
        },
      ],
      [
        'expo-build-properties',
        {
          android: {
            minSdkVersion: 26,
            usesCleartextTraffic: allowsPlainHttp,
          },
        },
      ],
      ['expo-image'],
      ['expo-sharing'],
      ['expo-web-browser'],
      // No file sharing: the wallet's storage lives in Documents, which it would open to the Files app.
      ['expo-file-system'],
      [
        "expo-splash-screen",
        {
          // The Ground token of each theme (DESIGN.md), so the first screen appears on the same color.
          "backgroundColor": "#F5F5F5",
          "image": "./assets/splash-light.png",
          "dark": {
            "image": "./assets/splash-dark.png",
            "backgroundColor": "#060607"
          },
          "imageWidth": 200
        }
      ],
      [
        "expo-secure-store",
        {
          "faceIDPermission": "Allow $(PRODUCT_NAME) to access your Face ID biometric data."
        }
      ],
      [
        "expo-local-authentication",
        {
          "faceIDPermission": "Allow $(PRODUCT_NAME) to use Face ID."
        }
      ],
      // Local notifications only: APNs and FCM arrive with a push server.
      [
        'expo-notifications',
        {
          enableRemoteNotifications: false,
          // Android draws only its alpha; without it the status bar shows a white square.
          icon: './assets/notification-icon.png',
        },
      ],
      [
        'app-icon-badge',
        {
          enabled: Env.APP_ENV !== 'production',
          badges: [
            // No version ribbon: the icon is native, so a per-release badge
            // would change the fingerprint and turn every OTA into a rebuild.
            {
              text: Env.APP_ENV,
              type: 'banner',
              color: 'white',
            },
          ],
        },
      ],
    ],
    extra: {
      ...ClientEnv,
      eas: {
        projectId: Env.EAS_PROJECT_ID,
      },
    },
  }
};
