import 'tsx/cjs'
import type { ConfigContext, ExpoConfig } from '@expo/config'

import { appVersion, ClientEnv, Env } from './env'

export default ({ config }: ConfigContext): ExpoConfig => {
  if (!Env) throw new Error('Env is empty')

  // Plain-HTTP chain backends (a regtest Esplora on the LAN, a loopback custom
  // chain) are a development need; release environments keep ATS and Android's
  // cleartext block in force.
  const allowsPlainHttp = Env.APP_ENV === 'dev' || Env.APP_ENV === 'regtest'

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
      supportsTablet: true,
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSCameraUsageDescription: 'Allow $(PRODUCT_NAME) to use the camera to scan QR codes.',
        ...(allowsPlainHttp && {
          NSAppTransportSecurity: { NSAllowsArbitraryLoads: true },
          NSLocalNetworkUsageDescription:
            'Allow $(PRODUCT_NAME) to reach blockchain backends on your local network.',
        }),
      },
    },
    android: {
      permissions: ['android.permission.CAMERA'],
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#2E3C4B',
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
      [
        "expo-file-system",
        {
          "supportsOpeningDocumentsInPlace": true,
          "enableFileSharing": true
        }
      ],
      [
        "expo-splash-screen",
        {
          "backgroundColor": "#FFFFFF",
          "image": "./assets/splash.png",
          "dark": {
            "image": "./assets/splash.png",
            "backgroundColor": "#13161D"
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
      [
        "expo-local-authentication",
        {
          "faceIDPermission": "Allow $(PRODUCT_NAME) to use Face ID."
        }
      ],
      // Local notifications only: APNs and FCM arrive with a push server.
      ['expo-notifications', { enableRemoteNotifications: false }],
    ],
    extra: {
      ...ClientEnv,
      eas: {
        projectId: Env.EAS_PROJECT_ID,
      },
    },
  }
};
