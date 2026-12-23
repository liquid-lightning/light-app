import type { LightningScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { lightningQueries } from '@/api/modules/lightning'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'

/**
 * The node's asset-wallet fee balance in the native asset, which pays the
 * network fees of every issued-asset send, and whether it is empty, with why
 * that matters (light-app `AssetFeeBalanceRow`, `SheetHost.kt:1381`).
 */
export function useFeeBalance(scope: LightningScope) {
  const { t } = useTranslation()
  const native = useLightningAssets(scope).native
  const feeBalance = useQuery(lightningQueries.feeBalance(scope)).data

  return {
    native,
    /** Undefined until read. */
    balance: feeBalance?.balance,
    isShort: feeBalance?.balance === '0',
    /** Why an empty fee balance must be topped up; null until it can be said. */
    shortReason:
      native === undefined
        ? null
        : t(
            'Network fees are paid in {{symbol}} from the asset wallet. Top it up before sending.',
            { symbol: native.symbol },
          ),
  }
}
