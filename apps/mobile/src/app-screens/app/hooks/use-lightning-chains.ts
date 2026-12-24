import { type AccountGroupId, CHAIN_FAMILIES, type ChainRecord } from '@repo/wallet-core'
import { useQueries } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { type ScopedChain, useWalletSelection } from '@/api/modules/wallet'

import { lightningGate } from './use-lightning'

/**
 * The wallet's networks as Settings → Networks lists them: in `CHAIN_FAMILIES`
 * order, then the wallet's order within a family.
 */
export function inNetworkOrder(chains: ChainRecord[]) {
  return CHAIN_FAMILIES.flatMap(family => chains.filter(chain => chain.family === family))
}

/** Each chain's Lightning gate (`useLightning`), in the order given. */
function useScopedLightning(chains: ScopedChain[]) {
  const availability = useQueries({
    queries: chains.map(({ scope }) => lightningQueries.availability(scope)),
  })
  const status = useQueries({
    queries: chains.map(({ scope }, index) => ({
      ...lightningQueries.status(scope, 'passive'),
      enabled: availability[index]?.data?.available === true,
    })),
  })

  return chains.flatMap((scopedChain, index) => {
    const chainAvailability = availability[index]
    const chainStatus = status[index]

    return chainAvailability && chainStatus
      ? [{ scopedChain, ...lightningGate(chainAvailability, chainStatus) }]
      : []
  })
}

/**
 * The selected account's Lightning on every network shown, in
 * `CHAIN_FAMILIES` order: the network with the account on it, and its gate
 * (`useLightning`). Lightning is per chain: a chain offers it when a service
 * serves it, and the account enables it there. Renders inside the wallet
 * selection guard.
 */
export function useLightningChains() {
  return useScopedLightning(useWalletSelection().selected)
}

/**
 * An account's Lightning on every network of the wallet, shown or not, in
 * `inNetworkOrder`. Renders inside the wallet selection guard.
 */
export function useAccountLightningChains(accountGroupId: AccountGroupId) {
  return useAccountsLightningChains([accountGroupId])
}

/** `useAccountLightningChains` of several accounts, one account's networks after another's. */
export function useAccountsLightningChains(accountGroupIds: readonly AccountGroupId[]) {
  const { chains } = useWalletSelection()

  return useScopedLightning(
    accountGroupIds.flatMap(accountGroupId =>
      inNetworkOrder(chains).map(chain => ({
        chain,
        scope: { accountGroupId, chainId: chain.id },
      })),
    ),
  )
}
