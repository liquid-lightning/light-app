import { useIsFocused } from 'expo-router'
import type { PropsWithChildren } from 'react'
import { SharedTransitionBoundary } from 'react-native-reanimated'

/**
 * A screen shared elements move from and to, active while it shows. Goes around each screen of a
 * stack (`screenLayout`), never around a navigator: an active boundary hides those inside it.
 */
export function UiTransitionScreen({ children }: PropsWithChildren) {
  const isFocused = useIsFocused()

  return <SharedTransitionBoundary isActive={isFocused}>{children}</SharedTransitionBoundary>
}
