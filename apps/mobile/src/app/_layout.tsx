import '../../global.css'
import '@/core/crypto/install'
import { captureTraceOrigin } from '@repo/logger'
import { BottomSheetProvider } from '@swmansion/react-native-bottom-sheet'
import { type Href, Stack } from 'expo-router'
import { DefaultTheme, ThemeProvider } from 'expo-router/react-navigation'
import * as SplashScreen from 'expo-splash-screen'
// import '@react-native/js-polyfills'
import { Spinner } from 'heroui-native'
import { HeroUINativeProvider } from 'heroui-native'
import { PropsWithChildren, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useCSSVariable } from 'uniwind'

import { APIProvider } from '@/api/client'
import AppInitializationErrorFallback from '@/common/AppInitializationErrorFallback'
import WalletSessionGate from '@/common/WalletSessionGate'
import { localAttention } from '@/core/attention/local-adapter'
import { initLogging, logger } from '@/core/logging'
import { localAuthStore, UserActionsInLocalAuth } from '@/store/modules/local-auth'
import { walletSessionStore } from '@/store/modules/wallet-session'
import { walletConnectStore } from '@/store/modules/walletconnect'
import Toasts from '@/ui/Toasts'

initLogging()

const log = logger.child({ module: 'app-init' })

// Once per process and independent of the lock: a dApp's requests reach the
// core, which holds them until the wallet is unlocked.
walletConnectStore.start()

// Once per process too: a request that waits while the app is in the
// background is announced with a notification.
localAttention.start()

// oxlint-disable-next-line typescript/no-floating-promises
SplashScreen.preventAutoHideAsync()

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
              {/* Host for ModalBottomSheet: modal sheets render into it to cover the whole screen. */}
              <BottomSheetProvider>
                <StoresHydratedGuard>
                  <AppStack />
                </StoresHydratedGuard>
              </BottomSheetProvider>
            </HeroUINativeProvider>
          </APIProvider>
        </KeyboardProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  )
}

function AppStack() {
  const { hasVault, isUnlocked } = walletSessionStore.useStatus()
  const hasPendingWallet = walletSessionStore.useHasPendingWallet()
  const localAuthAction = localAuthStore.useCurrentLocalAuthAction()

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

  useEffect(() => {
    SplashScreen.hide()
  }, [])

  const background = useCSSVariable('--background')
  const foreground = useCSSVariable('--foreground')
  const surface = useCSSVariable('--surface')
  const accent = useCSSVariable('--accent')
  const border = useCSSVariable('--border')

  return (
    <ThemeProvider
      value={{
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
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
              {/* A dapp's request, over whatever is on screen; swiping it down rejects. */}
              <Stack.Screen name='dapp-request' options={{ presentation: 'modal' }} />
            </Stack.Protected>
          </Stack>
        )
      })()}

      <Toasts />
    </ThemeProvider>
  )
}

function StoresHydratedGuard({ children }: PropsWithChildren) {
  const isLocalAuthStoreHydrated = localAuthStore.useLocalAuthStore(state => state._hasHydrated)
  const hydrationError = localAuthStore.useLocalAuthStore(state => state._hydrationError)
  const initLocalAuthStore = localAuthStore.useInitLocalAuthStore()

  const [isInitialized, setIsInitialized] = useState(false)
  const [initError, setInitError] = useState<Error>()

  const didInit = useRef(false)

  useEffect(() => {
    // The store persists to SecureStore, so its state is the default until
    // rehydration lands. Initializing before that reads defaults, not the
    // user's real settings.
    if (!isLocalAuthStoreHydrated) return
    // Hydration finished but failed — initializing against defaults here is
    // what would turn an unreadable credential store into a fresh install.
    if (hydrationError) return
    if (didInit.current) return
    didInit.current = true

    // Captured before the await so the record points at initialization, not at
    // the catch that observes the rejection.
    const origin = captureTraceOrigin()

    const init = async () => {
      try {
        await initLocalAuthStore()
        await walletSessionStore.forgetLocalAuthWithoutWallet()
      } catch (error) {
        log.error(
          'Application initialization failed',
          error,
          { step: 'local-auth-store' },
          { originStack: origin.stack },
        )
        setInitError(error instanceof Error ? error : new Error(String(error)))
      }
      setIsInitialized(true)
    }

    void init()
  }, [hydrationError, initLocalAuthStore, isLocalAuthStoreHydrated])

  return (
    <View style={{ flex: 1 }}>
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

        if (initError) {
          return <AppInitializationErrorFallback error={initError} />
        }

        if (!isInitialized || !isLocalAuthStoreHydrated) {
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
