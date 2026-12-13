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

export function hostOf(url: string | undefined): string | undefined {
  if (!url) return undefined

  try {
    return new URL(url).host || undefined
  } catch {
    return undefined
  }
}
