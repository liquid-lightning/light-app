import { Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

// A deep link into a settings page still has the settings root underneath.
export const unstable_settings = { initialRouteName: 'index' }

export default function SettingsLayout() {
  const { t } = useTranslation()

  return (
    <Stack
      screenOptions={{
        headerBackButtonDisplayMode: 'minimal',
        headerShadowVisible: false,
        headerTitle: ({ children }) => <UiStackHeaderTitle>{children}</UiStackHeaderTitle>,
      }}
    >
      <Stack.Screen name='index' options={{ headerShown: false }} />
      {/* The account page titles itself with the account's name. */}
      <Stack.Screen name='account/[accountGroupId]/index' options={{ title: '' }} />
      <Stack.Screen
        name='account/[accountGroupId]/connected-dapps/index'
        options={{ title: t('Connected dapps') }}
      />
      {/* The dapp page titles itself with the dapp's host. */}
      <Stack.Screen
        name='account/[accountGroupId]/connected-dapps/[sessionId]'
        options={{ title: '' }}
      />
      <Stack.Screen name='add-account' options={{ title: t('Add account') }} />
      {/* The wallet page titles itself with the wallet's number. */}
      <Stack.Screen name='wallet/[walletId]' options={{ title: '' }} />
      <Stack.Screen name='networks/index' options={{ title: t('Networks') }} />
      <Stack.Screen name='networks/add' options={{ title: t('Add network') }} />
      {/* The network page titles itself with the network's name. */}
      <Stack.Screen name='networks/[chainId]' options={{ title: '' }} />
    </Stack>
  )
}
