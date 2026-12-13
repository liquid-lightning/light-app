import { useIsFocused } from 'expo-router/react-navigation'
import { useSyncExternalStore } from 'react'
import { AppState } from 'react-native'

const subscribeToAppState = (onChange: () => void) => {
  const subscription = AppState.addEventListener('change', onChange)
  return () => subscription.remove()
}

const isAppStateActive = () => AppState.currentState === 'active'

/**
 * Whether a GPU surface is worth rendering right now: its screen is focused,
 * the app is in the foreground, and the caller's own `active` condition holds.
 *
 * Nothing pauses on its own. A native tab keeps its screens mounted, a stack
 * keeps the screen under a pushed one mounted, and a WebGPU canvas keeps
 * rendering offscreen when detached — so without this, every surface renders
 * all the time. For a `SkiaGraphiteView` it is not just waste: a view
 * that is not on screen never presents and never drops a recording, so they
 * queue up and all replay on the main thread when it shows again.
 *
 * `active` is for conditions only the caller knows, such as the surface being
 * scrolled off screen or covered.
 *
 * Must be called inside a navigation screen, and outside a Skia `<Canvas>`:
 * Skia renders its children with its own reconciler, where navigation context
 * does not reach. Call it in the component that renders the canvas and pass
 * the result (or a `useRenderClock`) down.
 */
export function useRenderVisibility(active = true): boolean {
  const isFocused = useIsFocused()
  const isAppActive = useSyncExternalStore(subscribeToAppState, isAppStateActive)

  return active && isFocused && isAppActive
}
