import type { ChainGroup } from '../ChainGroup'
import type { ChainRecord } from '../ChainRecord'
import { ChainSettingsError } from '../errors'
import type { SecureChainStore } from './secureChainStore'

export type ChainGroupSource = Pick<ChainGroup, 'chains' | 'id' | 'identifyChain'>

/**
 * Stores a user-added network under the CAIP-2 id its group reads from its settings (for
 * Liquid, the backend's genesis block); a network the wallet already has is refused.
 */
export async function addUnlockedChainRecord(
  chainStore: SecureChainStore,
  chain: Omit<ChainRecord, 'id'>,
  chainGroups: readonly ChainGroupSource[],
): Promise<ChainRecord> {
  const group = chainGroups.find(candidate => candidate.id === chain.chainGroupId)

  if (!group) throw new Error(`Unknown chain group: ${chain.chainGroupId}`)

  const id = await group.identifyChain(chain)
  const store = await chainStore.getUnlockedChainStoreState()
  const known =
    Object.hasOwn(store.chains, id) ||
    chainGroups.some(candidate => candidate.chains.some(builtIn => builtIn.id === id))

  if (known) {
    throw new ChainSettingsError('chain-exists', `This network already exists: ${id}`, {
      chainId: id,
    })
  }

  const added: ChainRecord = { ...chain, id }

  await chainStore.setUnlockedChainRecord(added)

  return added
}
