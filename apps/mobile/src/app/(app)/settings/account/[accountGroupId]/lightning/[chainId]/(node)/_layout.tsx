import { Stack } from 'expo-router'

import { AccountLightningGuard } from '@/app-screens/app/screens/Settings/screens/Account/Lightning/components/AccountLightningGuard'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

// The account's Lightning tools on the branch's network need Lightning enabled
// there; the guard sends the branch back to the network's Lightning page otherwise.
export default function AccountLightningNodeLayout() {
  return (
    <AccountLightningGuard>
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          headerTitle: ({ children }) => <UiStackHeaderTitle>{children}</UiStackHeaderTitle>,
        }}
      />
    </AccountLightningGuard>
  )
}
