import '../../global.css'
import '@/core/crypto/install'
import { type Href, Stack } from 'expo-router'
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation'
// import '@react-native/js-polyfills'
import { HeroUINativeProvider } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useCSSVariable, useUniwind } from 'uniwind'

import { APIProvider } from '@/api/client'
import { AppToasts } from '@/app-screens/components/AppToasts'
import { StoresHydratedGuard } from '@/app-screens/components/StoresHydratedGuard'
import WalletSessionGate from '@/app-screens/components/WalletSessionGate'
import { dappRequestHost } from '@/app-screens/dapp-request/dapp-request-host'
import { useActiveConfirmation } from '@/app-screens/dapp-request/hooks/use-active-confirmation'
import { localAttention } from '@/core/attention/local-adapter'
import { initLogging } from '@/core/logging'
import { localAuthStore, UserActionsInLocalAuth } from '@/store/modules/local-auth'
import { walletSessionStore } from '@/store/modules/wallet-session'
import { walletConnectStore } from '@/store/modules/walletconnect'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

initLogging()

// Once per process and independent of the lock: a dApp's requests reach the
// core, which holds them until the wallet is unlocked.
walletConnectStore.start()

// Once per process too: a request that waits while the app is in the
// background is announced with a notification.
localAttention.start()

// Once per process as well: the confirmation the core puts on screen opens the
// dapp request page over whatever shows.
dappRequestHost.start()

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
  const isPaired = walletConnectStore.useStore(state => state.pairing.state === 'paired')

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
              {/* The WalletConnect scanner, over whichever tab opened it. A pairing
                  that succeeds removes it, also from under the dapp's proposal; the
                  scanner's openers forget the finished pairing first. */}
              <Stack.Protected guard={!isPaired}>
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
              </Stack.Protected>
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

      <AppToasts />
    </ThemeProvider>
  )
}
