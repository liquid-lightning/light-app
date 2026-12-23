import type { AssetId, LightningScope, Msat } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'

import { useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { baseUnitsToMsat } from '@/common/lightning/msat-units'

/** What the account's wallet holds on the scope's network, by asset, in msat as the node counts. */
export function useWalletAmounts(scope: LightningScope) {
  const holdings = useQuery({
    ...walletQueries.holdings(useWalletSelection()),
    select: ({ assets }) =>
      assets &&
      Object.fromEntries(
        assets
          .filter(({ chainId }) => chainId === scope.chainId)
          .map((holding): [AssetId, Msat] => [
            holding.assetId,
            baseUnitsToMsat(positionOf(holding, 'onchain')?.amount ?? '0'),
          ]),
      ),
  })

  return {
    /** Undefined until read. */
    amounts: holdings.data ?? undefined,
    isError: !holdings.data && holdings.isError,
    refetch: holdings.refetch,
  }
}
