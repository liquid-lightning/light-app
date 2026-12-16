import type { AccountGroupId } from '@repo/wallet-core'
import { useQueries } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { type ScopedChain, useWalletSelection } from '@/api/modules/wallet'

import { lightningGate } from './use-lightning'

/**
 * The account's Lightning on each family's selected network, in
 * `CHAIN_FAMILIES` order: the network with the account on it, and its gate
 * (`useLightning`). Lightning is per chain: a chain offers it when a service
 * serves it, and the account enables it there. The selected account unless
 * `accountGroupId` names another (an account's settings). Renders inside the
 * wallet selection guard.
 */
export function useLightningChains(accountGroupId?: AccountGroupId) {
  const { accountGroup, selected } = useWalletSelection()
  const chains: ScopedChain[] = selected.map(({ chain }) => ({
    chain,
    scope: { accountGroupId: accountGroupId ?? accountGroup.id, chainId: chain.id },
  }))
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
