import { Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { HomeProvider } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

// A deep link into an asset or the activity still has the overview underneath.
export const unstable_settings = { initialRouteName: 'index' }

// Every Home screen reads the selected account and network from one provider,
// which owns their loading and failure.
export default function HomeLayout() {
  const { t } = useTranslation()

  return (
    <HomeProvider>
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          headerTitle: ({ children }) => <UiStackHeaderTitle>{children}</UiStackHeaderTitle>,
        }}
      >
        <Stack.Screen name='index' options={{ headerShown: false }} />
        <Stack.Screen name='activity' options={{ title: t('Activity') }} />
        <Stack.Screen name='receive' options={{ title: t('Receive') }} />
        <Stack.Screen name='send' options={{ title: t('Send') }} />
        <Stack.Screen name='connect-dapp' options={{ title: t('Connect a dapp') }} />
        {/* The asset screen titles itself with the asset's name. */}
        <Stack.Screen name='asset/[assetId]' options={{ title: '' }} />
        {/* The Lightning branch has a stack of its own, which draws the headers. */}
        <Stack.Screen name='lightning' options={{ headerShown: false }} />
      </Stack>
    </HomeProvider>
  )
}
