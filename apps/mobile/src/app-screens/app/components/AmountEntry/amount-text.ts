// "1,234,567", pasted: one separator between groups of three. A single one ("1,234") could be a
// decimal one, unless the amount takes no decimals.
const GROUPED = /^\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*$/u

function ungroup(text: string, decimals: number) {
  const separators = text.replace(/\d/gu, '').length

  return GROUPED.test(text) && (separators > 1 || decimals === 0)
    ? text.replace(/[.,]/gu, '')
    : text
}

/**
 * What was typed or pasted into an amount field, as the field keeps it: digits with one `.`
 * whichever separator the keyboard offers, and at most `decimals` after it (none for whole
 * units). In a pasted "1,234.56" the last separator is the decimal one.
 */
export function toAmountText(text: string, decimals: number): string {
  const clean = ungroup(text.replace(/[^\d.,]/gu, ''), decimals)
  const first = clean.search(/[.,]/u)
  // A separator typed again after "1.2" is dropped; another kind after groups is the decimal one.
  const last = clean.search(/[.,](?!.*[.,])/u)
  const at = clean[first] === clean[last] ? first : last
  const digits = (part: string) => part.replace(/\D/gu, '')

  if (at === -1) return digits(clean).replace(/^0+(?=\d)/u, '')

  const whole = digits(clean.slice(0, at)).replace(/^0+(?=\d)/u, '')
  const fraction = digits(clean.slice(at + 1)).slice(0, decimals)

  return decimals === 0 ? whole : `${whole || '0'}.${fraction}`
}
