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
import { initLogging, logger } from '@/core/logging'
import { authStore } from '@/store/modules/auth'
import { localAuthStore, UserActionsInLocalAuth } from '@/store/modules/local-auth'
import Toasts from '@/ui/Toasts'

initLogging()

const log = logger.child({ module: 'app-init' })

// oxlint-disable-next-line typescript/no-floating-promises
SplashScreen.preventAutoHideAsync()

// Where a signed-in user who still owes a local-auth step lands. A screen whose
// guard turns false redirects to its `redirectTo`, or else to the path of the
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
  const isAuthorized = authStore.useIsAuthorized()
  const isUserNeedToLocalAuth = localAuthStore.useUserNeedToLocalAuth()
  const localAuthAction = localAuthStore.useCurrentLocalAuthAction()
  // Only while signed in: signed out, `auth` is the destination and the guards'
  // default fallback already resolves to it.
  const localAuthHref =
    isAuthorized && localAuthAction ? LOCAL_AUTH_ROUTES[localAuthAction] : undefined

  localAuthStore.useAppStateLock()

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
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={isAuthorized}>
          <Stack.Protected guard={isUserNeedToLocalAuth}>
            <Stack.Screen name='(local-auth)' />
          </Stack.Protected>
          <Stack.Protected guard={!isUserNeedToLocalAuth} redirectTo={localAuthHref}>
            <Stack.Screen name='(app)' />
          </Stack.Protected>
        </Stack.Protected>

        <Stack.Protected guard={!isAuthorized} redirectTo={localAuthHref}>
          <Stack.Screen name='auth' />
        </Stack.Protected>
      </Stack>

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
