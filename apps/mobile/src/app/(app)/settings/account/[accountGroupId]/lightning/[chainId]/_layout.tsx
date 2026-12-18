import { Stack } from 'expo-router'

import { AccountLightningGuard } from '@/app-screens/app/screens/Settings/screens/Account/Lightning/components/AccountLightningGuard'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

// An account's Lightning tools work on one chain (`chainId`) for the account in
// the URL, and need Lightning enabled there; the guard sends the branch back to
// the account's Lightning page otherwise.
export default function AccountLightningLayout() {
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
