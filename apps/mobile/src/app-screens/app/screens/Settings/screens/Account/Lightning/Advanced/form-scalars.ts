// The node's own fields (CLN and xpay), as the Advanced pages type them.

/** The node's `u32` fields: CLTV, the retry time and the maximum delay. */
export const U32_MAX = 2 ** 32 - 1

/** CLN's final CLTV delta when an invoice or a route check names none (light-app's prefill). */
export const DEFAULT_FINAL_CLTV = 18

const WHOLE_NUMBER = /^\d+$/u

/** A whole number typed in a field, up to `max`; null when it is not one. */
export function parseWholeNumber(text: string, max = Number.MAX_SAFE_INTEGER): number | null {
  if (!WHOLE_NUMBER.test(text)) return null

  const value = Number(text)

  return value <= max ? value : null
}

/** A comma-separated list (layers, short channel ids), its items trimmed and blanks dropped. */
export function splitList(text: string): string[] {
  return text
    .split(',')
    .map(item => item.trim())
    .filter(item => item !== '')
}
