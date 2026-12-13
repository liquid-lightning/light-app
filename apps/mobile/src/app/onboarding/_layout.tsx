import { Stack } from 'expo-router'

import { GeneratedPhraseProvider } from '@/app-screens/onboarding/components/GeneratedPhraseProvider'

// A deep link into create, verify or import still has Intro underneath.
export const unstable_settings = { initialRouteName: 'index' }

// The generated phrase lives in this layout's provider: shared by create and
// verify, never in the URL or storage, and gone once onboarding unmounts.
export default function OnboardingLayout() {
  return (
    <GeneratedPhraseProvider>
      <Stack
        screenOptions={{
          title: '',
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          // Transparent on both platforms (iOS draws it so by default), so the
          // pages offset their content by the header height the same way.
          headerTransparent: true,
        }}
      >
        <Stack.Screen name='index' options={{ headerShown: false }} />
      </Stack>
    </GeneratedPhraseProvider>
  )
}
