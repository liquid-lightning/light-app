import { Stack, useIsFocused } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import type { PropsWithChildren } from 'react'
import { SharedTransitionBoundary } from 'react-native-reanimated'
import { ScopedTheme } from 'uniwind'

import { RootNavigationTheme } from '@/app-screens/components/RootNavigationTheme'
import { GeneratedPhraseProvider } from '@/app-screens/onboarding/components/GeneratedPhraseProvider'

// A deep link into create, verify or import still has Intro underneath.
export const unstable_settings = { initialRouteName: 'index' }

// The steps that open from Intro.
const INTRO_EXIT_OPTIONS = { animation: 'fade', animationMatchesGesture: true } as const

// Each step is a boundary for shared element transitions, active while it shows.
function ScreenBoundary({ children }: PropsWithChildren) {
  const isFocused = useIsFocused()

  return <SharedTransitionBoundary isActive={isFocused}>{children}</SharedTransitionBoundary>
}

// The generated phrase lives in this layout's provider: shared by create and
// verify, never in the URL or storage, and gone once onboarding unmounts.
export default function OnboardingLayout() {
  return (
    // Onboarding is a night scene in both appearances: its pages, native
    // headers and status bar stay dark whatever the system setting.
    <ScopedTheme theme='dark'>
      <RootNavigationTheme>
        <StatusBar style='light' />
        <GeneratedPhraseProvider>
          <Stack
            screenLayout={({ children }) => <ScreenBoundary>{children}</ScreenBoundary>}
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
            {/* The night scene stays still while the content changes; the back swipe fades too. */}
            <Stack.Screen name='create' options={INTRO_EXIT_OPTIONS} />
            <Stack.Screen name='import' options={INTRO_EXIT_OPTIONS} />
          </Stack>
        </GeneratedPhraseProvider>
      </RootNavigationTheme>
    </ScopedTheme>
  )
}
