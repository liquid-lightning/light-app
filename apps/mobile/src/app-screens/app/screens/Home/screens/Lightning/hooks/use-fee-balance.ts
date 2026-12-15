import type { LightningScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { lightningQueries } from '@/api/modules/lightning'
import { useLightningAssets } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'

/** What the fee balance is short for: an issued-asset send needs more than zero, a channel the service's minimum. */
export type FeeBalancePurpose = 'send' | 'channel'

/**
 * The node's asset-wallet fee balance in the native asset, which pays the
 * network fees of every issued-asset send and channel open, and whether it is
 * short for `purpose`, with why (light-app `AssetFeeBalanceRow`, `SheetHost.kt:1381`).
 */
export function useFeeBalance(scope: LightningScope, purpose: FeeBalancePurpose) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const native = useLightningAssets(scope).native
  const feeBalance = useQuery(lightningQueries.feeBalance(scope)).data

  const required = purpose === 'channel' ? feeBalance?.assetChannelMinimum : '1'
  const isShort =
    feeBalance !== undefined &&
    required !== undefined &&
    BigInt(feeBalance.balance) < BigInt(required)

  const shortReason = (() => {
    if (!native) return null
    if (purpose === 'send') {
      return t(
        'Network fees are paid in {{symbol}} from the asset wallet. Top it up before sending.',
        { symbol: native.symbol },
      )
    }
    if (required === undefined) return null

    return t(
      'Opening an asset channel needs at least {{amount}} here: part stays in the channel as its fee reserve, the rest pays the funding transaction. Top it up first.',
      { amount: format(required, native) },
    )
  })()

  return {
    native,
    /** Undefined until read. */
    balance: feeBalance?.balance,
    isShort,
    /** Why the fee balance must be topped up for `purpose`; null until it can be said. */
    shortReason,
  }
}
