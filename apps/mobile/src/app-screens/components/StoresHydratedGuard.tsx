import { queryOptions, useQuery } from '@tanstack/react-query'
import * as SplashScreen from 'expo-splash-screen'
import { Spinner } from 'heroui-native'
import type { PropsWithChildren } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { localAuthStore } from '@/store/modules/local-auth'
import { walletSessionStore } from '@/store/modules/wallet-session'

import AppInitializationErrorFallback from './AppInitializationErrorFallback'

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

/**
 * Renders the app once the persisted local-auth store is hydrated and the
 * startup work ran, holding the splash screen until then. A failure of either
 * shows the initialization fallback instead.
 */
export function StoresHydratedGuard({ children }: PropsWithChildren) {
  const { t } = useTranslation()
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
              <Spinner size='lg' accessibilityLabel={t('Loading')} />
            </View>
          )
        }

        return children
      })()}
    </View>
  )
}
