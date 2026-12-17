import { HeroUINativeProvider } from 'heroui-native'
import type { PropsWithChildren } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { APIProvider } from '@/api/client'

/** What every screen of the app renders inside: the root layout's providers. */
export function RootProviders({ children }: PropsWithChildren) {
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardProvider>
          <APIProvider>
            <HeroUINativeProvider>{children}</HeroUINativeProvider>
          </APIProvider>
        </KeyboardProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  )
}
