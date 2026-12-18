import { MSAT_PER_BASE_UNIT, type Msat } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import type { MsatAsset } from '@/common/lightning/msat-units'
import { useMsatFormat } from '@/common/lightning/use-msat-format'

export type ReadMsatAmount = { msat: Msat; issue: null } | { msat: null; issue: string }

type ReadOptions = {
  /** The most the amount may be; none: no limit. */
  available?: Msat | null
  /**
   * A Lightning payment or invoice takes msat. Everything on chain (top-ups,
   * withdrawals, node sends, channels) takes whole base units: sats, or an
   * asset's smallest unit.
   */
  allowsMsat?: boolean
}

/**
 * Reads an amount typed in the display unit: above zero, in whole base units
 * unless `allowsMsat`, and at most `available` when given. Every Lightning
 * amount field reads its amount with it.
 */
export function useReadMsatAmount() {
  const { t } = useTranslation()
  const { parse } = useMsatFormat()

  return (
    input: string,
    asset: MsatAsset,
    { available, allowsMsat = false }: ReadOptions = {},
  ): ReadMsatAmount => {
    const fail = (issue: string) => ({ msat: null, issue })

    if (input.trim() === '') return fail(t('Enter an amount.'))

    const msat = parse(input, asset)

    if (msat === null) return fail(t('Enter a valid amount.'))
    if (BigInt(msat) === 0n) return fail(t('Enter an amount greater than zero.'))
    if (!allowsMsat && BigInt(msat) % MSAT_PER_BASE_UNIT !== 0n) {
      return fail(t('Enter a whole number of sats.'))
    }
    if (available != null && BigInt(msat) > BigInt(available)) {
      return fail(t('That is more than is available.'))
    }

    return { msat, issue: null }
  }
}
