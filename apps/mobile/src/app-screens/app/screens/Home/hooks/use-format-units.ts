import { formatUnits } from '@repo/wallet-core'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

// Hermes implements `Intl.NumberFormat.prototype.formatToParts` on Android
// only, so the separators are read off a formatted sample. Five integer digits
// keep the group separator in locales that leave four-digit numbers ungrouped.
function separatorsOf(language: string) {
  const sample = new Intl.NumberFormat(language).format(12345.6)
  const [, group = ',', decimal = '.'] = /^12(\D*)345(\D+)6$/u.exec(sample) ?? []

  return { group, decimal }
}

/**
 * Formats an amount in base units as whole units, grouped by thousands with
 * the active language's separators. The digits never pass through a JS
 * number, so every unit of precision survives.
 */
export function useFormatUnits() {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? i18n.language
  const { group, decimal } = useMemo(() => separatorsOf(language), [language])

  return (amountSats: string, decimals: number) => {
    const [whole = '', fraction] = formatUnits(amountSats, decimals).split('.')
    const grouped = whole.replace(/\B(?=(\d{3})+$)/gu, group)

    return fraction === undefined ? grouped : `${grouped}${decimal}${fraction}`
  }
}
