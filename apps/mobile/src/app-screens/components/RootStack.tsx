import { type Href, Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

/** Which of the root navigator's branches can be shown now. */
export type RootStackAccess = {
  onboarding: boolean
  localAuth: boolean
  app: boolean
  /** Inside `app`: how a dapp's pairing goes. */
  connectDapp: boolean
  /** Inside `app`: a dapp's request. */
  dappRequest: boolean
}

/**
 * The root navigator: onboarding, local auth and the app, each shown only while `access`
 * allows it. A screen whose guard turns false goes to `redirectTo`, or else to the path of the
 * navigator's first allowed sibling.
 */
export function RootStack({
  access,
  redirectTo,
}: {
  access: RootStackAccess
  redirectTo?: Href | { name: string }
}) {
  const { t } = useTranslation()

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={access.onboarding} redirectTo={redirectTo}>
        <Stack.Screen name='onboarding' />
      </Stack.Protected>
      <Stack.Protected guard={access.localAuth} redirectTo={redirectTo}>
        <Stack.Screen name='(local-auth)' />
      </Stack.Protected>
      <Stack.Protected guard={access.app} redirectTo={redirectTo}>
        <Stack.Screen name='(app)' />
        {/* The wallet's scanner, over the tabs; it draws its own close button. */}
        <Stack.Screen name='scan' options={{ presentation: 'fullScreenModal' }} />
        {/* How a dapp's pairing goes, from a link or the scanner. A pairing
            that succeeds removes it, also from under the dapp's proposal; the
            scanner's openers forget the finished pairing first. */}
        <Stack.Protected guard={access.connectDapp}>
          <Stack.Screen
            name='connect-dapp'
            options={{
              presentation: 'modal',
              headerShown: true,
              headerShadowVisible: false,
              headerTitle: ({ children }) => <UiStackHeaderTitle>{children}</UiStackHeaderTitle>,
              title: t('Connect a dapp'),
            }}
          />
        </Stack.Protected>
        {/* The selected account's dapps, over the tabs; its stack draws the headers. */}
        <Stack.Screen name='dapps' options={{ presentation: 'modal' }} />
        {/* A dapp's request, over whatever is on screen; swiping it down rejects.
            It leaves once the core has nothing on screen: a guard turning false
            removes the route without asking its prevent-remove. */}
        <Stack.Protected guard={access.dappRequest}>
          <Stack.Screen name='dapp-request' options={{ presentation: 'modal' }} />
        </Stack.Protected>
      </Stack.Protected>
    </Stack>
  )
}
