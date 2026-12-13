import { useEffect } from 'react'
import { type SharedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated'

/**
 * Milliseconds of animation time that only advance while `running`.
 *
 * A drop-in replacement for Skia's `useClock`, which is an always-on frame
 * callback with no way to stop it: a mounted `useClock` keeps a `<Canvas>`
 * replaying every frame on a hidden tab, behind a pushed screen, or with the
 * app in the background. Pair it with `useRenderVisibility()`.
 *
 * Time stands still while paused and resumes where it stopped, so an
 * animation never jumps ahead by the time it spent off screen.
 */
export function useRenderClock(running: boolean): SharedValue<number> {
  const clock = useSharedValue(0)

  const frame = useFrameCallback(({ timeSincePreviousFrame }) => {
    'worklet'
    // `null` on the first frame after every start, so a resume adds nothing.
    clock.value += timeSincePreviousFrame ?? 0
  }, false)

  useEffect(() => {
    frame.setActive(running)
  }, [frame, running])

  return clock
}
