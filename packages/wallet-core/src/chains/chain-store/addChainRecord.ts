import type { ChainGroup } from '../ChainGroup'
import type { ChainRecord } from '../ChainRecord'
import type { SecureChainStore } from './secureChainStore'

export type ChainGroupSource = Pick<ChainGroup, 'chains' | 'id'>

export async function addUnlockedChainRecord(
  chainStore: SecureChainStore,
  chain: ChainRecord,
  chainGroups: readonly ChainGroupSource[],
): Promise<void> {
  if (!chainGroups.some(group => group.id === chain.chainGroupId)) {
    throw new Error(`Unknown chain group: ${chain.chainGroupId}`)
  }

  const store = await chainStore.getUnlockedChainStoreState()
  const known =
    Object.hasOwn(store.chains, chain.id) ||
    chainGroups.some(group => group.chains.some(candidate => candidate.id === chain.id))

  if (known) {
    throw new Error(`This network already exists: ${chain.id}`)
  }

  await chainStore.setUnlockedChainRecord(chain)
}
