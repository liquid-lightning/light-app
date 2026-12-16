export function formatUnits(amount: bigint | string, decimals: number) {
  const text = typeof amount === 'bigint' ? amount.toString() : amount
  const negative = text.startsWith('-')
  const raw = negative ? text.slice(1) : text

  if (!/^\d+$/u.test(raw)) return '0'

  const digits = raw.padStart(decimals + 1, '0')
  const whole = digits.slice(0, digits.length - decimals)
  const fraction = digits.slice(digits.length - decimals).replace(/0+$/u, '')
  const sign = negative ? '-' : ''

  return fraction ? `${sign}${whole}.${fraction}` : `${sign}${whole}`
}

/**
 * `value` (digits with at most one `.` and at most `decimals` fraction digits, surrounding
 * whitespace ignored) in base units, without leading zeros; null for anything else, `''` and `'.'`
 * included.
 */
export function parseUnits(value: string, decimals: number): string | null {
  const match = /^(\d*)(?:\.(\d*))?$/u.exec(value.trim())

  if (!match) return null

  const whole = match[1] ?? ''
  const fraction = match[2] ?? ''

  if ((whole === '' && fraction === '') || fraction.length > decimals) return null

  return `${whole}${fraction.padEnd(decimals, '0')}`.replace(/^0+(?=\d)/u, '')
}

export function hostOf(url: string | undefined): string | undefined {
  if (!url) return undefined

  try {
    return new URL(url).host || undefined
  } catch {
    return undefined
  }
}
