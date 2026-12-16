import { Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { useWalletSelection } from '@/api/modules/wallet'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

// A deep link into the activity or a Lightning page still has the overview underneath.
export const unstable_settings = { initialRouteName: 'index' }

export default function HomeLayout() {
  const { t } = useTranslation()
  const { accountGroup } = useWalletSelection()

  return (
    // Screens opened for one account keep nothing of it once another is
    // selected (a switch, or the removal of the selected one): Home starts over.
    <Stack
      key={accountGroup.id}
      screenOptions={{
        headerBackButtonDisplayMode: 'minimal',
        headerShadowVisible: false,
        headerTitle: ({ children }) => <UiStackHeaderTitle>{children}</UiStackHeaderTitle>,
      }}
    >
      {/* The overview's header items come from the overview itself (its `Stack.Toolbar`s). */}
      <Stack.Screen name='index' options={{ title: '' }} />
      <Stack.Screen name='activity' options={{ title: t('Activity') }} />
      <Stack.Screen name='receive' options={{ title: t('Receive') }} />
      <Stack.Screen name='send' options={{ title: t('Send') }} />
      {/* Each chain's Lightning branch has a stack of its own, which draws the headers. */}
      <Stack.Screen name='lightning/[chainId]' options={{ headerShown: false }} />
    </Stack>
  )
}
