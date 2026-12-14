import type { ChainGroup, ChainGroupDapps } from '../chains/ChainGroup'
import type { ChainGroupId, ChainId, ChainRecord } from '../chains/ChainRecord'
import type { WalletRpcDispatcher } from '../wallet-rpc/types'

/** What the dApp core reads of a chain group: its dapp side and which methods its registry serves. */
export type DappChainGroupSource = Pick<ChainGroup, 'dapps' | 'id'> & {
  walletRpcDispatcher: Pick<WalletRpcDispatcher<never>, 'methods' | 'readMethods'>
}

/** A chain served to dapps: its record and its owning chain group's dapp side and methods. */
export type DappChain = {
  chain: ChainRecord
  /** The chain's name as its group shows it. */
  name: string
  dapps: ChainGroupDapps
  methods: readonly string[]
  readMethods: readonly string[]
}

export type DappChains = {
  /** The chain group that owns `chainGroupId` and serves dapps; undefined otherwise. */
  group: (chainGroupId: ChainGroupId) => DappChainGroupSource | undefined
  /** `chainId` with its owner (the record's `chainGroupId`); null unless that group serves dapps. */
  resolve: (chainId: ChainId) => Promise<DappChain | null>
}

export function createDappChains({
  chainGroups,
  listChains,
}: {
  chainGroups: readonly DappChainGroupSource[]
  /** Every chain the wallet knows: built-in and user-added. Rejects while locked. */
  listChains: () => Promise<readonly ChainRecord[]>
}): DappChains {
  const group: DappChains['group'] = chainGroupId =>
    chainGroups.find(candidate => candidate.id === chainGroupId && candidate.dapps)

  return {
    group,
    async resolve(chainId) {
      const chain = (await listChains()).find(candidate => candidate.id === chainId)
      const owner = chain && group(chain.chainGroupId)

      if (!chain || !owner?.dapps) return null

      return {
        chain,
        dapps: owner.dapps,
        methods: owner.walletRpcDispatcher.methods,
        name: owner.dapps.chainName(chain),
        readMethods: owner.walletRpcDispatcher.readMethods,
      }
    },
  }
}
