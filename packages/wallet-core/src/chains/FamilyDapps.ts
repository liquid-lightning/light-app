import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { DappSessionAccounts } from '../dapps/dappAccountScope'
import type { WalletEventPayload } from '../ports'
import type { WalletRpcBaseContext, WalletRpcRequest } from '../wallet-rpc/types'
import type { ChainRecordOf } from './ChainRecord'
import type { ChainFamily } from './families'

/**
 * An account change a chain family tells the dapps connected on one of its chains about. The
 * network the person looks at is no news to a dapp: each of its requests names its own.
 */
export type FamilyAccountsChange = {
  /** The session's CAIP-10 accounts on the chain; none while locked. */
  accounts: readonly string[]
  cause?: WalletEventPayload['cause']
}

/** A JSON-RPC notification on one chain, the `notification` of a CAIP-319 `wallet_notify`. */
export type FamilyNotification = { method: string; params: unknown }

/** What a chain family serving dapps adds (`ChainFamilyModule.dapps`), on one of its chains. */
export type FamilyDapps<F extends ChainFamily> = {
  /** The methods the family's registry serves. */
  methods: readonly string[]
  /** The methods that share data without signing or spending; only these may run without asking. */
  readMethods: readonly string[]
  /** The CAIP-217 `notifications` a dapp may hold on the family's chains. */
  notifications: readonly string[]
  /** How the family names one of its chains to the person, so no network passes for another. */
  chainName: (chain: ChainRecordOf<F>) => string
  /** The CAIP-10 accounts of `accountGroupIds` on `chain`, in that order. Unlocked only. */
  accountsOn: (
    chain: ChainRecordOf<F>,
    accountGroupIds: readonly AccountGroupId[],
  ) => Promise<string[]>
  /** The notifications that follow a change of the session's accounts. */
  notificationsAfter: (change: FamilyAccountsChange) => FamilyNotification[]
  /**
   * Runs `request` on the family's registry for a dapp holding `accounts`; `context`
   * carries the caller's authorization, confirmation surface and requester.
   */
  dispatch: (input: {
    accounts: DappSessionAccounts
    chain: ChainRecordOf<F>
    context: WalletRpcBaseContext
    request: WalletRpcRequest
  }) => Promise<unknown>
}
