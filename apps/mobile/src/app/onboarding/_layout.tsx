import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useUniwind } from 'uniwind'

import { RootNavigationTheme } from '@/app-screens/components/RootNavigationTheme'
import { GeneratedPhraseProvider } from '@/app-screens/onboarding/components/GeneratedPhraseProvider'
import { UiTransitionScreen } from '@/ui/UiTransitionScreen'

// A deep link into create, verify or import still has Intro underneath.
export const unstable_settings = { initialRouteName: 'index' }

// The steps that open from Intro.
const INTRO_EXIT_OPTIONS = { animation: 'fade', animationMatchesGesture: true } as const

// The generated phrase lives in this layout's provider: shared by create and
// verify, never in the URL or storage, and gone once onboarding unmounts.
export default function OnboardingLayout() {
  const { theme } = useUniwind()

  return (
    <RootNavigationTheme>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <GeneratedPhraseProvider>
        <Stack
          // Intro's Create wallet moves to where Create saves the phrase.
          screenLayout={({ children }) => <UiTransitionScreen>{children}</UiTransitionScreen>}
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
          {/* The background stays still while the content changes; the back swipe fades too. */}
          <Stack.Screen name='create' options={INTRO_EXIT_OPTIONS} />
          <Stack.Screen name='import' options={INTRO_EXIT_OPTIONS} />
        </Stack>
      </GeneratedPhraseProvider>
    </RootNavigationTheme>
  )
}
