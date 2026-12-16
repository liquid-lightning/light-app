import { useState } from 'react'

/**
 * A key for one move of money, whatever source moves it: the source returns
 * the first outcome of a key, so a retry with it never moves twice.
 */
export function createIdempotencyKey(): string {
  return globalThis.crypto.randomUUID()
}

/**
 * The key of the move `input` describes: one per submitted input, kept while
 * that input is retried, new once the input changes. `input` is the move as
 * it is sent (JSON-serialisable), without its key.
 */
export function useIdempotencyKey(input: unknown): string {
  const serialized = JSON.stringify(input)
  const [bound, setBound] = useState(() => ({ serialized, key: createIdempotencyKey() }))

  if (bound.serialized === serialized) return bound.key

  // A different move: its own key, derived while rendering rather than in an effect.
  const next = { serialized, key: createIdempotencyKey() }

  setBound(next)

  return next.key
}
