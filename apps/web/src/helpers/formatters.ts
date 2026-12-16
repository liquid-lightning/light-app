import dayjs from 'dayjs'
import enDayjsLocal from 'dayjs/locale/en'
import { formatUnits } from 'viem'

/** Integer amount in base units (wei, lamports, satoshis). */
type BaseUnits = bigint | number | string

export const setDayjsLocale = (locale: 'en') => {
  const nextLocale = {
    en: enDayjsLocal,
  }[locale]

  dayjs.locale(nextLocale)
}

export function formatBigNumber(
  value: BaseUnits,
  decimals = 18,
  cfg?: {
    fixedPrecision?: number
  },
) {
  try {
    const formattedValue = formatUnits(BigInt(value), decimals)

    if (cfg?.fixedPrecision) {
      const [integerPart, decimalPart] = formattedValue.split('.')
      const fixedDecimalPart = decimalPart ? decimalPart.slice(0, cfg.fixedPrecision) : ''
      return `${integerPart}${fixedDecimalPart ? `.${fixedDecimalPart}` : ''}`
    }

    return formattedValue
  } catch (error) {
    return '-'
  }
}

function formatAmountWithSuffix(amount: string | bigint): [string, string] {
  try {
    const suffixes = ['', 'K', 'M', 'B', 'T', 'Q', 'S', 'O', 'N']
    let suffixIndex = 0
    let formattedAmount = Number(amount)

    while (formattedAmount >= 1000 && suffixIndex < suffixes.length - 1) {
      formattedAmount /= 1000
      suffixIndex++
    }
    return [formattedAmount.toFixed(1), suffixes[suffixIndex]]
  } catch (error) {
    return ['-', '-']
  }
}

export function formatBalance(amount: BaseUnits, decimals: bigint | number = 18): string {
  try {
    const formattedAmount = formatUnits(BigInt(amount), Number(decimals))
    const [convertedAmount, suffix] = formatAmountWithSuffix(formattedAmount)

    const fmtCfg = new Intl.NumberFormat(navigator.language, {
      minimumFractionDigits: 0,
      maximumFractionDigits: Math.min(4, Number(decimals)),
      roundingMode: 'trunc',
      roundingPriority: 'lessPrecision',
    })

    if (suffix) {
      return fmtCfg.format(Number(convertedAmount)) + suffix
    }

    return fmtCfg.format(Number(formattedAmount))
  } catch (error) {
    return '-'
  }
}

export function abbrCenter(addr: string, start = 4, end = 4) {
  return `${addr.slice(0, start)}...${addr.slice(-end)}`
}

export function bnMax(...args: bigint[]) {
  return args.reduce((m, e) => (e > m ? e : m))
}

export function bnMin(...args: bigint[]) {
  return args.reduce((m, e) => (e < m ? e : m))
}
