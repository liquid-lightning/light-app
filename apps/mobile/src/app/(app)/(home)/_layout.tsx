import { Stack, useIsFocused } from 'expo-router'
import type { PropsWithChildren } from 'react'
import { useTranslation } from 'react-i18next'
import { SharedTransitionBoundary } from 'react-native-reanimated'

import { useWalletSelection } from '@/api/modules/wallet'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

// A deep link into an asset or a Lightning page still has the overview underneath.
export const unstable_settings = { initialRouteName: 'index' }

// Each screen is a boundary for shared element transitions, active while it shows: an activity
// row grows into its transaction's page.
function ScreenBoundary({ children }: PropsWithChildren) {
  const isFocused = useIsFocused()

  return <SharedTransitionBoundary isActive={isFocused}>{children}</SharedTransitionBoundary>
}

export default function HomeLayout() {
  const { t } = useTranslation()
  const { accountGroup } = useWalletSelection()

  return (
    // Screens opened for one account keep nothing of it once another is
    // selected (a switch, or the removal of the selected one): Home starts over.
    <Stack
      key={accountGroup.id}
      screenLayout={({ children }) => <ScreenBoundary>{children}</ScreenBoundary>}
      screenOptions={{
        headerBackButtonDisplayMode: 'minimal',
        headerShadowVisible: false,
        headerTitle: ({ children }) => <UiStackHeaderTitle>{children}</UiStackHeaderTitle>,
      }}
    >
      {/* The overview's header items come from the overview itself (its `Stack.Toolbar`s). */}
      <Stack.Screen name='index' options={{ title: '' }} />
      {/* The asset's page names it in its title itself. */}
      <Stack.Screen name='asset' options={{ title: '' }} />
      <Stack.Screen name='transaction' options={{ title: '' }} />
      <Stack.Screen name='receive' options={{ title: t('Receive') }} />
      <Stack.Screen name='send' options={{ title: t('Send') }} />
      {/* Each chain's Lightning branch has a stack of its own, which draws the headers. */}
      <Stack.Screen name='lightning/[chainId]' options={{ headerShown: false }} />
    </Stack>
  )
}
