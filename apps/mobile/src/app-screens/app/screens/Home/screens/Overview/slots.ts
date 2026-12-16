import type { AccountHoldings, ChainId, Holding } from '@repo/wallet-core'
import type { UseQueryResult } from '@tanstack/react-query'

import type { ScopedChain } from '@/api/modules/wallet'

/**
 * One slide of the assets carousel. Each selected network always yields its native asset, so
 * until its wallet sync lands a placeholder holds the network's place, and a failed sync with no
 * data shows as an error there.
 */
export type AssetsSlot =
  | { kind: 'holding'; key: string; scopedChain: ScopedChain; holding: Holding }
  | { kind: 'placeholder'; key: string; scopedChain: ScopedChain }
  | { kind: 'error'; key: string; scopedChain: ScopedChain }

/** Which slide the carousel is on: its key, and its position for when that slide is gone. */
export type SlotSelection = { key?: string; index: number }

// A network's placeholder and error slides share one key, so a landing sync keeps the selection.
const chainSlotKey = (chainId: ChainId) => `chain:${chainId}`

/** Each selected network's wallet sync, in `selected` order; undefined until the holdings are read. */
export function onchainStatesOf(
  selected: readonly ScopedChain[],
  holdings: AccountHoldings | undefined,
) {
  return selected.map(
    ({ chain }) =>
      holdings?.chains.find(candidate => candidate.chainId === chain.id)?.sources.onchain ??
      undefined,
  )
}

/**
 * The carousel's slides, per selected network in order: its holdings once its wallet sync is
 * ready; a placeholder while it syncs or the holdings are not read yet; an error when it failed
 * with no data (or the holdings could not be read), followed by what other sources hold there.
 */
export function assetsSlotsOf(
  selected: readonly ScopedChain[],
  holdings: UseQueryResult<AccountHoldings>,
): AssetsSlot[] {
  const { data } = holdings
  const onchainStates = onchainStatesOf(selected, data)

  return selected.flatMap((scopedChain, index): AssetsSlot[] => {
    const key = chainSlotKey(scopedChain.chain.id)
    const state = onchainStates[index]

    if (data === undefined && holdings.isError) return [{ kind: 'error', key, scopedChain }]
    if (state === undefined || state.state === 'loading') {
      return [{ kind: 'placeholder', key, scopedChain }]
    }

    const holdingSlots = (data?.assets ?? [])
      .filter(holding => holding.chainId === scopedChain.chain.id)
      .map((holding): AssetsSlot => ({
        kind: 'holding',
        key: holding.assetId,
        scopedChain,
        holding,
      }))

    if (state.state === 'error') return [{ kind: 'error', key, scopedChain }, ...holdingSlots]

    return holdingSlots
  })
}

/**
 * The selected slide: the one with the selection's key; once a network's placeholder gave way to
 * its holdings, that network's first (its native asset); otherwise the selection's position.
 */
export function selectedSlotOf(slots: readonly AssetsSlot[], selection: SlotSelection) {
  return (
    slots.find(slot => slot.key === selection.key) ??
    slots.find(slot => chainSlotKey(slot.scopedChain.chain.id) === selection.key) ??
    slots[Math.min(selection.index, slots.length - 1)]
  )
}
