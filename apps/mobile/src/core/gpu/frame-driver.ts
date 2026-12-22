import { useCallback, useEffect, useState } from 'react'
import { type FrameInfo, useFrameCallback } from 'react-native-reanimated'
import {
  createSynchronizable,
  scheduleOnRuntimeWithId,
  type Synchronizable,
  type WorkletRuntime,
} from 'react-native-worklets'

type FlushAnimationFrame = (timestamp: number) => void

type VsyncScope = { __flushVsyncAnimationFrame?: FlushAnimationFrame }

/** One per runtime: whether a flush is queued or running there. */
const flushesInFlight = new Map<number, Synchronizable<boolean>>()

function getFlushInFlight(runtime: WorkletRuntime) {
  let inFlight = flushesInFlight.get(runtime.runtimeId)
  if (!inFlight) {
    inFlight = createSynchronizable(false)
    flushesInFlight.set(runtime.runtimeId, inFlight)
  }
  return inFlight
}

/**
 * Replaces a worker runtime's `requestAnimationFrame` with one driven by the
 * display.
 *
 * Worklets gives worker runtimes a polyfill that is a plain timer: callbacks
 * run `animationQueuePollingRate` (16 ms) after they were requested, plus
 * whatever the frame took. That caps a frame loop below 60 fps on a 120 Hz
 * screen and drifts against the display, so frames land unevenly.
 *
 * Here, callbacks wait until {@link useVsyncAnimationFrames} flushes them from
 * the display link, with the display's timestamp. While nothing is visible
 * nothing flushes, so a paused scene costs no CPU at all — including three's
 * internal frame loop, which otherwise re-requests a frame forever.
 *
 * Runs once, as the runtime's initializer.
 */
export function installVsyncAnimationFrame() {
  'worklet'
  let queued = new Map<number, FrameRequestCallback>()
  let flushing = new Map<number, FrameRequestCallback>()
  let nextHandle = 1

  const scope = globalThis as unknown as VsyncScope & typeof globalThis

  scope.requestAnimationFrame = (callback: FrameRequestCallback) => {
    const handle = nextHandle++
    queued.set(handle, callback)
    return handle
  }

  // Also drops a callback of the frame being flushed, for a callback that
  // cancels another (a scene tearing down mid-frame).
  scope.cancelAnimationFrame = (handle: number | null | undefined) => {
    if (handle == null) return
    queued.delete(handle)
    flushing.delete(handle)
  }

  scope.__flushVsyncAnimationFrame = timestamp => {
    flushing = queued
    queued = new Map()

    for (const callback of flushing.values()) {
      // An exception escaping a worker runtime's event loop aborts the app.
      try {
        callback(timestamp)
      } catch (error) {
        console.error('[vsync] Animation frame callback failed', error)
      }
      globalThis.__callMicrotasks?.()
    }

    flushing = new Map()
  }
}

function flushAnimationFrame(timestamp: number, inFlight: Synchronizable<boolean>) {
  'worklet'
  try {
    ;(globalThis as unknown as VsyncScope).__flushVsyncAnimationFrame?.(timestamp)
  } finally {
    inFlight.setBlocking(false)
  }
}

/**
 * Flushes `runtime`'s animation frames once per display frame while `active`.
 *
 * Ticks on the display link through a Reanimated frame callback, which only
 * schedules the flush: the frames themselves render on `runtime`'s thread.
 * A flush is never queued behind another, so a frame that runs long drops
 * display frames instead of building a backlog.
 *
 * Every mounted consumer keeps its own callback, and whichever fires first in
 * a frame schedules the flush for all of them. The runtime must have been
 * created with {@link installVsyncAnimationFrame} in its initializer.
 */
export function useVsyncAnimationFrames(runtime: WorkletRuntime, active: boolean) {
  const [{ runtimeId, inFlight }] = useState(() => ({
    runtimeId: runtime.runtimeId,
    inFlight: getFlushInFlight(runtime),
  }))

  // One callback for the hook's life: a new one would be registered again on every render.
  const onFrame = useCallback(
    ({ timestamp }: FrameInfo) => {
      'worklet'
      if (inFlight.getDirty()) return
      inFlight.setBlocking(true)
      scheduleOnRuntimeWithId(runtimeId, flushAnimationFrame, timestamp, inFlight)
    },
    [inFlight, runtimeId],
  )
  const frame = useFrameCallback(onFrame, false)

  useEffect(() => {
    frame.setActive(active)
  }, [frame, active])
}
