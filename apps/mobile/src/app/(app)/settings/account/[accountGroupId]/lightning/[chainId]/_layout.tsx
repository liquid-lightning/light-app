import { Stack } from 'expo-router'

import { AccountLightningChainGuard } from '@/app-screens/app/screens/Settings/screens/Account/Lightning/components/AccountLightningChainGuard'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

// An account's Lightning on one network (`chainId`, one of the wallet's) for the
// account in the URL; the guard sends the branch back to Settings, or to the
// account's Lightning, otherwise. The node tools gate on Lightning in `(node)`.
export default function AccountLightningChainLayout() {
  return (
    <AccountLightningChainGuard>
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          headerTitle: ({ children }) => <UiStackHeaderTitle>{children}</UiStackHeaderTitle>,
        }}
      />
    </AccountLightningChainGuard>
  )
}
