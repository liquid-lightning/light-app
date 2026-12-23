import { Stack, useIsFocused } from 'expo-router'
import type { PropsWithChildren } from 'react'
import { useTranslation } from 'react-i18next'
import { SharedTransitionBoundary } from 'react-native-reanimated'

import { useWalletSelection } from '@/api/modules/wallet'
import { LightningGuard } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

// A deep link into an asset or a Lightning page still has the overview underneath.
export const unstable_settings = { initialRouteName: 'index' }

// The routes that work on one chain's Lightning (`chainId`, a selected network).
const LIGHTNING_ROUTES = 'lightning/[chainId]/'

// Each screen is a boundary for shared element transitions, active while it shows: an activity
// row grows into its transaction's page. The Lightning ones need Lightning enabled for the
// selected account; they share this stack instead of having one of their own, whose first
// screen would have no way back.
function ScreenFrame({ routeName, children }: PropsWithChildren<{ routeName: string }>) {
  const isFocused = useIsFocused()

  return (
    <SharedTransitionBoundary isActive={isFocused}>
      {(() => {
        if (!routeName.startsWith(LIGHTNING_ROUTES)) return children

        return <LightningGuard>{children}</LightningGuard>
      })()}
    </SharedTransitionBoundary>
  )
}

export default function HomeLayout() {
  const { t } = useTranslation()
  const { accountGroup } = useWalletSelection()

  return (
    // Screens opened for one account keep nothing of it once another is
    // selected (a switch, or the removal of the selected one): Home starts over.
    <Stack
      key={accountGroup.id}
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
      <Stack.Screen name='receive' options={{ title: t('Receive') }} />
      <Stack.Screen name='send' options={{ title: t('Send') }} />
    </Stack>
  )
}
