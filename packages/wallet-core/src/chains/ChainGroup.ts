import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainGroupLightning } from '../lightning/contract'
import type { WalletEventPayload } from '../ports'
import type {
  WalletRpcBaseContext,
  WalletRpcDispatcher,
  WalletRpcRequest,
} from '../wallet-rpc/types'
import type { ChainGroupId, ChainId, ChainRecord } from './ChainRecord'

/** A wallet event a chain group tells the dapps connected on one of its chains about. */
export type ChainGroupWalletChange =
  | {
      event: 'accountsChanged'
      /** The session's CAIP-10 accounts on the chain; none while locked. */
      accounts: readonly string[]
      cause?: WalletEventPayload['cause']
    }
  | { event: 'chainChanged' }

/** A JSON-RPC notification on one chain, the `notification` of a CAIP-319 `wallet_notify`. */
export type ChainGroupNotification = { method: string; params: unknown }

/** What a chain group serving dapps adds; the method registry is its `walletRpcDispatcher`. */
export type ChainGroupDapps = {
  /** The CAIP-217 `notifications` the group sends on its chains. */
  notifications: readonly string[]
  /** How the group names one of its chains to the person, so no network passes for another. */
  chainName: (chain: ChainRecord) => string
  /** The CAIP-10 accounts of `accountGroupIds` on `chainId`, in that order. Unlocked only. */
  accountsOn: (chainId: ChainId, accountGroupIds: readonly AccountGroupId[]) => Promise<string[]>
  /** The notifications that follow a wallet change on `chainId`. */
  notificationsAfter: (change: ChainGroupWalletChange, chainId: ChainId) => ChainGroupNotification[]
  /**
   * Runs `request` on the group's registry for a dapp holding `accountGroupIds`; `context` carries
   * the caller's authorization, confirmation surface and requester.
   */
  dispatch: (input: {
    accountGroupIds: readonly AccountGroupId[]
    chainId: ChainId
    context: WalletRpcBaseContext
    request: WalletRpcRequest
  }) => Promise<unknown>
}

export type ChainGroup<
  TContext extends WalletRpcBaseContext = WalletRpcBaseContext,
  TChain extends ChainRecord = ChainRecord,
> = {
  chains: readonly TChain[]
  id: ChainGroupId
  /** A `WalletMethodRegistry<TContext>` (wallet-methods) is this dispatcher type. */
  walletRpcDispatcher: WalletRpcDispatcher<TContext>
  /**
   * The CAIP-2 id of the network a chain's settings reach, per the group's namespace profile;
   * `previous` is the stored record an edit replaces. Rejects with a `ChainSettingsError`.
   */
  identifyChain: (chain: Omit<ChainRecord, 'id'>, previous?: ChainRecord) => Promise<ChainId>
  /** Set when the group serves dapps on its chains. */
  dapps?: ChainGroupDapps
  /** Set when the group offers Lightning on some of its chains. */
  lightning?: ChainGroupLightning
}
