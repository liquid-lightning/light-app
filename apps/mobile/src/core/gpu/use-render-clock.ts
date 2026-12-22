import { useCallback, useEffect } from 'react'
import {
  type FrameInfo,
  type SharedValue,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated'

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

  // One callback for the hook's life: a new one would be registered again on every render, and
  // each registration loses a frame of time.
  const onFrame = useCallback(
    ({ timeSincePreviousFrame }: FrameInfo) => {
      'worklet'
      // `null` on the first frame after every start, so a resume adds nothing.
      clock.set(clock.get() + (timeSincePreviousFrame ?? 0))
    },
    [clock],
  )
  const frame = useFrameCallback(onFrame, false)

  useEffect(() => {
    frame.setActive(running)
  }, [frame, running])

  return clock
}
