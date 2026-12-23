import { useNavigation, usePreventRemove } from 'expo-router'
import { useRef } from 'react'

type Options = {
  /** Whether back stays on the screen; false lets it leave. */
  isActive?: boolean
  /** Back to the step before; null while the step can't be left. */
  onBack: (() => void) | null
}

/**
 * A step inside a screen: any way back returns to the step before instead of leaving the screen.
 * Resolves the way out: a navigation run through it passes.
 */
export function useStepBack({ isActive = true, onBack }: Options) {
  const navigation = useNavigation()
  const isLeavingRef = useRef(false)

  usePreventRemove(isActive, ({ data }) => {
    if (isLeavingRef.current) {
      navigation.dispatch(data.action)

      return
    }

    onBack?.()
  })

  return (navigate: () => void) => {
    isLeavingRef.current = true
    navigate()
  }
}
