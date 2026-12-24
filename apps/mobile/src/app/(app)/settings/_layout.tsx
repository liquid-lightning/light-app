import { Stack } from 'expo-router'
import type { PropsWithChildren } from 'react'
import { useTranslation } from 'react-i18next'

import { AccountLightningChainGuard } from '@/app-screens/app/screens/Settings/screens/Account/Lightning/components/AccountLightningChainGuard'
import { AccountLightningGuard } from '@/app-screens/app/screens/Settings/screens/Account/Lightning/components/AccountLightningGuard'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

// A deep link into a settings page still has the settings root underneath.
export const unstable_settings = { initialRouteName: 'index' }

// An account's Lightning on one network (`chainId`, one of the wallet's) for the account in the
// URL; its node's tools (`(node)`) also need Lightning enabled there.
const LIGHTNING_ROUTES = 'account/[accountGroupId]/lightning/[chainId]/'
const NODE_ROUTES = `${LIGHTNING_ROUTES}(node)/`

// The guards of the Lightning pages, which share this stack instead of having one of their own,
// whose first screen would have no way back.
function ScreenFrame({ routeName, children }: PropsWithChildren<{ routeName: string }>) {
  if (!routeName.startsWith(LIGHTNING_ROUTES)) return children

  return (
    <AccountLightningChainGuard>
      {(() => {
        if (!routeName.startsWith(NODE_ROUTES)) return children

        return <AccountLightningGuard>{children}</AccountLightningGuard>
      })()}
    </AccountLightningChainGuard>
  )
}

export default function SettingsLayout() {
  const { t } = useTranslation()

  return (
    <Stack
      screenLayout={({ children, route }) => (
        <ScreenFrame routeName={route.name}>{children}</ScreenFrame>
      )}
      screenOptions={{
        // A page that says nothing here names itself.
        title: '',
        headerBackButtonDisplayMode: 'minimal',
        headerShadowVisible: false,
        headerTitle: ({ children }) => <UiStackHeaderTitle>{children}</UiStackHeaderTitle>,
      }}
    >
      <Stack.Screen name='index' options={{ headerShown: false }} />
      <Stack.Screen name='accounts' options={{ title: t('Accounts') }} />
      <Stack.Screen name='import-phrase' options={{ title: t('Import phrase') }} />
      <Stack.Screen
        name='account/[accountGroupId]/connected-dapps/index'
        options={{ title: t('Connected dapps') }}
      />
      <Stack.Screen name='networks/index' options={{ title: t('Networks') }} />
      <Stack.Screen name='networks/all' options={{ title: t('All networks') }} />
    </Stack>
  )
}
