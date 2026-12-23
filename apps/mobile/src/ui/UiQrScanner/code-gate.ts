// A code out of the frame for this long has left it: shown again, it counts as a new one.
const OUT_OF_VIEW_MS = 1500

/**
 * Tells a new code from the frames of the one in view, which keep arriving while it stays there.
 * A code counts once until it leaves the frame, so showing it again reads it again.
 */
export function createCodeGate() {
  let last: { value: string; seenAt: number } | undefined

  return {
    /** Whether the code seen at `now` (ms) is a new one; `isPaused` lets none through. */
    passes(value: string, now: number, isPaused: boolean) {
      if (last?.value === value && now - last.seenAt < OUT_OF_VIEW_MS) {
        last.seenAt = now

        return false
      }
      // Not remembered: it is read once the pause ends, if it is still there.
      if (isPaused) return false

      last = { value, seenAt: now }

      return true
    },
  }
}
