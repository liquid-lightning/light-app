import { Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'

import WalletSelectionGuard from '@/app-screens/components/WalletSelectionGuard'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'
import { UiTransitionScreen } from '@/ui/UiTransitionScreen'

// A deep link into a dapp's page still has the list underneath.
export const unstable_settings = { initialRouteName: 'index' }

// The selected account's dapps, over the tabs (the root stack presents this
// branch modally, outside `(app)` and its guard): the list and a dapp's page
// stay inside the modal.
export default function DappsLayout() {
  const { t } = useTranslation()

  return (
    <WalletSelectionGuard>
      <Stack
        // A dapp's avatar moves from the list to its page.
        screenLayout={({ children }) => <UiTransitionScreen>{children}</UiTransitionScreen>}
        screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          headerTitle: ({ children }) => <UiStackHeaderTitle>{children}</UiStackHeaderTitle>,
        }}
      >
        <Stack.Screen name='index' options={{ title: t('Connected dapps') }} />
        {/* The dapp page titles itself with the dapp's name. */}
        <Stack.Screen name='[sessionId]' options={{ title: '' }} />
      </Stack>
    </WalletSelectionGuard>
  )
}
