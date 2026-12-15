import '../../global.css'
import '@/core/crypto/install'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { type Href, Stack } from 'expo-router'
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation'
import * as SplashScreen from 'expo-splash-screen'
// import '@react-native/js-polyfills'
import { Spinner } from 'heroui-native'
import { HeroUINativeProvider } from 'heroui-native'
import { PropsWithChildren } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useCSSVariable, useUniwind } from 'uniwind'

import { APIProvider } from '@/api/client'
import WalletSessionGate from '@/app-screens/components/WalletSessionGate'
import { useActiveConfirmation } from '@/app-screens/dapp-request/hooks/use-active-confirmation'
import AppInitializationErrorFallback from '@/common/AppInitializationErrorFallback'
import { localAttention } from '@/core/attention/local-adapter'
import { initLogging } from '@/core/logging'
import { localAuthStore, UserActionsInLocalAuth } from '@/store/modules/local-auth'
import { walletSessionStore } from '@/store/modules/wallet-session'
import { walletConnectStore } from '@/store/modules/walletconnect'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'
import UiToasts from '@/ui/UiToasts'

initLogging()

// Once per process and independent of the lock: a dApp's requests reach the
// core, which holds them until the wallet is unlocked.
walletConnectStore.start()

// Once per process too: a request that waits while the app is in the
// background is announced with a notification.
localAttention.start()

// oxlint-disable-next-line typescript/no-floating-promises
SplashScreen.preventAutoHideAsync()

// Startup work against the hydrated local-auth store, once per process: the
// cached result is never stale, never collected, and neither a failure nor a
// remount (Strict Mode included) runs it again.
const appInitQuery = queryOptions({
  queryKey: ['app-init'],
  queryFn: async () => {
    await localAuthStore.initLocalAuth()
    await walletSessionStore.forgetLocalAuthWithoutWallet()

    return null
  },
  staleTime: 'static',
  gcTime: Infinity,
  retry: false,
  retryOnMount: false,
  // Local work on the device: it never waits for a connection.
  networkMode: 'always',
  meta: {
    logContext: {
      message: 'Application initialization failed',
      fields: { step: 'local-auth-store' },
    },
  },
})

// Where a user who still owes a local-auth step lands. A screen whose guard
// turns false redirects to its `redirectTo`, or else to the path of the
// navigator's first allowed sibling. For `(local-auth)` that path is the group
// itself, which has no index route and resolves to +not-found, so the
// destination has to be a concrete screen.
const LOCAL_AUTH_ROUTES = {
  [UserActionsInLocalAuth.NeedToUnlock]: '/(local-auth)/lockscreen',
  [UserActionsInLocalAuth.NeedToEnableBiometrics]: '/(local-auth)/enable-biometrics',
  [UserActionsInLocalAuth.NeedToEnablePasscode]: '/(local-auth)/enable-passcode',
} as const satisfies Record<UserActionsInLocalAuth, Href>

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardProvider>
          <APIProvider>
            <HeroUINativeProvider>
              <StoresHydratedGuard>
                <AppStack />
              </StoresHydratedGuard>
            </HeroUINativeProvider>
          </APIProvider>
        </KeyboardProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  )
}

function AppStack() {
  const { t } = useTranslation()
  const { hasVault, isUnlocked } = walletSessionStore.useStatus()
  const hasPendingWallet = walletSessionStore.useHasPendingWallet()
  const localAuthAction = localAuthStore.useCurrentLocalAuthAction()
  const hasActiveConfirmation = useActiveConfirmation() !== null

  walletSessionStore.useAutoLock()

  // Onboarding produces the wallet, local auth is set up (or passed) for it,
  // and only then is the wallet stored or its session unlocked. The wallet
  // waits in memory until local auth is set up, so a stored wallet always has
  // a method.
  const needsOnboarding = !hasVault && !hasPendingWallet
  const needsLocalAuth = !needsOnboarding && localAuthAction !== null
  const needsSessionOpen = !needsOnboarding && localAuthAction === null && !isUnlocked

  // Where a blocked branch sends the user: the branch that is allowed right
  // now. Onboarding is a route of this navigator, so its name replaces the
  // blocked screen in the same render; none is needed while `(app)` is allowed.
  const allowedRoute = ((): Href | { name: string } | undefined => {
    if (needsOnboarding) return { name: 'onboarding' }
    if (localAuthAction !== null) return LOCAL_AUTH_ROUTES[localAuthAction]

    return undefined
  })()

  // Native headers and bars take their light/dark style from the navigation
  // theme's `dark` flag, so it follows the app theme rather than the default.
  const { theme } = useUniwind()
  const navigationTheme = theme === 'dark' ? DarkTheme : DefaultTheme
  const background = useCSSVariable('--background')
  const foreground = useCSSVariable('--foreground')
  const surface = useCSSVariable('--surface')
  const accent = useCSSVariable('--accent')
  const border = useCSSVariable('--border')

  return (
    <ThemeProvider
      value={{
        ...navigationTheme,
        colors: {
          ...navigationTheme.colors,
          primary: String(accent),
          background: String(background),
          text: String(foreground),
          card: String(surface),
          border: String(border),
        },
      }}
    >
      {(() => {
        // The session opens outside the navigator: no route may render
        // between a passed local auth and an open wallet.
        if (needsSessionOpen) return <WalletSessionGate />

        return (
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Protected guard={needsOnboarding} redirectTo={allowedRoute}>
              <Stack.Screen name='onboarding' />
            </Stack.Protected>
            <Stack.Protected guard={needsLocalAuth} redirectTo={allowedRoute}>
              <Stack.Screen name='(local-auth)' />
            </Stack.Protected>
            <Stack.Protected guard={!needsOnboarding && !needsLocalAuth} redirectTo={allowedRoute}>
              <Stack.Screen name='(app)' />
              {/* The WalletConnect scanner, over whichever tab opened it. */}
              <Stack.Screen
                name='connect-dapp'
                options={{
                  presentation: 'modal',
                  headerShown: true,
                  headerShadowVisible: false,
                  headerTitle: ({ children }) => (
                    <UiStackHeaderTitle>{children}</UiStackHeaderTitle>
                  ),
                  title: t('Connect a dapp'),
                }}
              />
              {/* The selected account's dapps, over the tabs; its stack draws the headers. */}
              <Stack.Screen name='dapps' options={{ presentation: 'modal' }} />
              {/* A dapp's request, over whatever is on screen; swiping it down rejects.
                  It leaves once the core has nothing on screen: a guard turning false
                  removes the route without asking its prevent-remove. */}
              <Stack.Protected guard={hasActiveConfirmation}>
                <Stack.Screen name='dapp-request' options={{ presentation: 'modal' }} />
              </Stack.Protected>
            </Stack.Protected>
          </Stack>
        )
      })()}

      <UiToasts />
    </ThemeProvider>
  )
}

function StoresHydratedGuard({ children }: PropsWithChildren) {
  const isLocalAuthStoreHydrated = localAuthStore.useLocalAuthStore(state => state._hasHydrated)
  const hydrationError = localAuthStore.useLocalAuthStore(state => state._hydrationError)
  const init = useQuery({
    ...appInitQuery,
    // The store persists to SecureStore, so its state is the default until
    // rehydration lands: initializing before that reads defaults, not the
    // user's real settings. After a failed hydration it would be what turns an
    // unreadable credential store into a fresh install.
    enabled: isLocalAuthStoreHydrated && !hydrationError,
  })

  // The first layout of whichever branch renders, the error fallbacks
  // included: the splash never outlives a failed start.
  return (
    <View style={{ flex: 1 }} onLayout={() => SplashScreen.hide()}>
      {(() => {
        if (hydrationError) {
          return (
            <AppInitializationErrorFallback
              error={
                hydrationError instanceof Error
                  ? hydrationError
                  : new Error('Store hydration failed', { cause: hydrationError })
              }
            />
          )
        }

        if (init.isError) {
          return (
            <AppInitializationErrorFallback
              error={
                init.error instanceof Error
                  ? init.error
                  : new Error('Application initialization failed', { cause: init.error })
              }
            />
          )
        }

        if (init.isPending) {
          return (
            <View className='bg-background flex-1 items-center justify-center'>
              <Spinner className='text-accent h-10 w-10' />
            </View>
          )
        }

        return children
      })()}
    </View>
  )
}
