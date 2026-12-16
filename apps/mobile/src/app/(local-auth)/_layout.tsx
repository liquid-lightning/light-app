import { Stack } from 'expo-router'

import { localAuthStore, UserActionsInLocalAuth } from '@/store/modules/local-auth'

export default function LocalAuth() {
  const action = localAuthStore.useCurrentLocalAuthAction()

  if (!action) return null

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={action === UserActionsInLocalAuth.NeedToEnableBiometrics}>
        <Stack.Screen name='enable-biometrics' />
      </Stack.Protected>
      <Stack.Protected guard={action === UserActionsInLocalAuth.NeedToEnablePasscode}>
        <Stack.Screen name='enable-passcode' />
        <Stack.Screen name='set-passcode' />
      </Stack.Protected>
      <Stack.Protected guard={action === UserActionsInLocalAuth.NeedToUnlock}>
        <Stack.Screen name='lockscreen' />
      </Stack.Protected>
    </Stack>
  )
}
