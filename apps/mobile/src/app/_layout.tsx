import '../../global.css'
import '@/core/crypto/install'
import type { Href } from 'expo-router'

import { AppToasts } from '@/app-screens/components/AppToasts'
import { RootNavigationTheme } from '@/app-screens/components/RootNavigationTheme'
import { RootProviders } from '@/app-screens/components/RootProviders'
import { RootStack } from '@/app-screens/components/RootStack'
import { StoresHydratedGuard } from '@/app-screens/components/StoresHydratedGuard'
import WalletSessionGate from '@/app-screens/components/WalletSessionGate'
import { dappRequestHost } from '@/app-screens/dapp-request/dapp-request-host'
import { useActiveConfirmation } from '@/app-screens/dapp-request/hooks/use-active-confirmation'
import { localAttention } from '@/core/attention/local-adapter'
import { initLogging } from '@/core/logging'
import { localAuthStore, UserActionsInLocalAuth } from '@/store/modules/local-auth'
import { walletSessionStore } from '@/store/modules/wallet-session'
import { walletConnectStore } from '@/store/modules/walletconnect'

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

// Once per process: the wallet locks after the auto-lock time in the background.
walletSessionStore.startAutoLock()

// Where a user who still owes a local-auth step lands. A screen whose guard
// turns false redirects to its `redirectTo`, or else to the path of the
// navigator's first allowed sibling. For `(local-auth)` that path is the group
// itself, which has no index route and resolves to +not-found, so the
// destination has to be a concrete screen.
const LOCAL_AUTH_ROUTES = {
  [UserActionsInLocalAuth.NeedToUnlock]: '/(local-auth)/lockscreen',
  [UserActionsInLocalAuth.NeedToEnableBiometrics]: '/(local-auth)/enable-biometrics',
  [UserActionsInLocalAuth.NeedToEnablePasscode]: '/(local-auth)/set-passcode',
} as const satisfies Record<UserActionsInLocalAuth, Href>

export default function RootLayout() {
  return (
    <RootProviders>
      <StoresHydratedGuard>
        <AppStack />
      </StoresHydratedGuard>
    </RootProviders>
  )
}

function AppStack() {
  const { hasVault, isUnlocked } = walletSessionStore.useStatus()
  const hasPendingWallet = walletSessionStore.useHasPendingWallet()
  const localAuthAction = localAuthStore.useCurrentLocalAuthAction()
  const hasActiveConfirmation = useActiveConfirmation() !== null
  const isPaired = walletConnectStore.useStore(state => state.pairing.state === 'paired')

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

  return (
    <RootNavigationTheme>
      {(() => {
        // The session opens outside the navigator: no route may render
        // between a passed local auth and an open wallet.
        if (needsSessionOpen) return <WalletSessionGate />

        return (
          <RootStack
            access={{
              onboarding: needsOnboarding,
              localAuth: needsLocalAuth,
              app: !needsOnboarding && !needsLocalAuth,
              connectDapp: !isPaired,
              dappRequest: hasActiveConfirmation,
            }}
            redirectTo={allowedRoute}
          />
        )
      })()}

      <AppToasts />
    </RootNavigationTheme>
  )
}
