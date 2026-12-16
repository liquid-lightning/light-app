import { Stack } from 'expo-router'

import { LightningGuard } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

// Every Lightning route works on one chain (`chainId`, a selected network) and
// needs Lightning enabled there for the selected account; the guard sends the
// branch back to Home otherwise.
export default function LightningLayout() {
  return (
    <LightningGuard>
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          headerTitle: ({ children }) => <UiStackHeaderTitle>{children}</UiStackHeaderTitle>,
        }}
      />
    </LightningGuard>
  )
}
