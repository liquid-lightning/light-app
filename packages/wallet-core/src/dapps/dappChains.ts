import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainId, ChainRecord, ChainRecordOf } from '../chains/ChainRecord'
import type { ChainFamily } from '../chains/families'
import type { FamilyDapps } from '../chains/FamilyDapps'
import type { LightningDapps } from '../lightning/dapps/createLightningDapps'
import type { WalletRpcBaseContext, WalletRpcRequest } from '../wallet-rpc/types'
import type { DappSessionAccounts } from './dappAccountScope'

/** What the dApp core reads of each family: its dapp side, when it serves dapps. */
export type DappChainFamilies = { [F in ChainFamily]: { dapps?: FamilyDapps<F> } }

/** What the dApp core reads of a family without one of its chains at hand. */
export type DappFamily = Pick<
  FamilyDapps<ChainFamily>,
  'methods' | 'notifications' | 'notificationsAfter' | 'readMethods'
>

/** A chain served to dapps: its record, and its family's dapp side on it. */
export type DappChain = DappFamily & {
  chain: ChainRecord
  /** The chain's name as its family shows it. */
  name: string
  /** The CAIP-10 accounts of `accountGroupIds` on the chain, in that order. Unlocked only. */
  accountsOn: (accountGroupIds: readonly AccountGroupId[]) => Promise<string[]>
  /** Runs `request` on the chain for a dapp holding `accounts`. */
  dispatch: (input: {
    accounts: DappSessionAccounts
    context: WalletRpcBaseContext
    request: WalletRpcRequest
  }) => Promise<unknown>
}

export type DappChains = {
  /** The dapp side of `family`; undefined unless it serves dapps. */
  group: (family: ChainFamily) => DappFamily | undefined
  /** `chainId` with its family's dapp side; null unless that family serves dapps. */
  resolve: (chainId: ChainId) => Promise<DappChain | null>
}

/**
 * The chains dapps reach, each with its family's dapp side and, where the wallet's provider runs
 * Lightning on the chain, the `lightning.*` methods beside the family's own.
 */
export function createDappChains({
  families,
  lightning,
  listChains,
}: {
  families: DappChainFamilies
  lightning?: LightningDapps
  /** Every chain the wallet knows: built-in and user-added. Rejects while locked. */
  listChains: () => Promise<readonly ChainRecord[]>
}): DappChains {
  const served = <F extends ChainFamily>(
    chain: ChainRecordOf<F> & ChainRecord,
  ): DappChain | null => {
    const dapps = families[chain.family].dapps

    if (!dapps) return null

    const name = dapps.chainName(chain)
    const overlay = lightning?.servesChain(chain) ? lightning : undefined

    return {
      accountsOn: accountGroupIds => dapps.accountsOn(chain, accountGroupIds),
      chain,
      dispatch: input =>
        overlay?.methods.includes(input.request.method)
          ? overlay.dispatch({ ...input, chain, network: name })
          : dapps.dispatch({ ...input, chain }),
      methods: overlay ? [...dapps.methods, ...overlay.methods] : dapps.methods,
      name,
      notifications: dapps.notifications,
      notificationsAfter: dapps.notificationsAfter,
      readMethods: overlay ? [...dapps.readMethods, ...overlay.readMethods] : dapps.readMethods,
    }
  }

  return {
    // A family's sessions hold Lightning methods only on chains that serve them, so its reads
    // are the Lightning reads too.
    group: family => {
      const dapps = families[family].dapps

      if (!dapps || !lightning) return dapps

      return {
        ...dapps,
        methods: [...dapps.methods, ...lightning.methods],
        readMethods: [...dapps.readMethods, ...lightning.readMethods],
      }
    },
    async resolve(chainId) {
      const chain = (await listChains()).find(candidate => candidate.id === chainId)

      return chain ? served<ChainFamily>(chain) : null
    },
  }
}
