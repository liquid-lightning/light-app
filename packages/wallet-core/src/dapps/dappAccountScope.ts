import { toCaip10AccountId } from '@repo/wallet-rpc'

import type { AccountGroupRecord } from '../accounts/account-registry/model/account-group'
import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import type { AccountGroupId, KeySourceId } from '../accounts/account-registry/model/identifiers'
import type { ChainId } from '../chains/ChainRecord'
import { WalletRpcUnauthorizedError } from '../wallet-rpc/errors'

/** One account group a dapp session holds. */
export type DappAccountTarget = {
  accountGroupId: AccountGroupId
  accountGroupIndex: number
  keySourceId?: KeySourceId
}

/** The accounts a dapp session holds on a chain. */
export type DappAccountScope = {
  /** The account a request that names none runs on. */
  default: DappAccountTarget | null
  targets: DappAccountTarget[]
}

/** The accounts a dapp session holds, as its record keeps them. */
export type DappSessionAccounts = {
  accountGroupIds: readonly AccountGroupId[]
  defaultAccountGroupId?: AccountGroupId
}

/**
 * The session's account groups that are in the wallet, in group order, and its default one: the
 * session's own, else the one selected in the wallet, else the first.
 */
export function buildDappAccountScope(
  input: DappSessionAccounts & { accountModel: AccountModelState },
): DappAccountScope {
  const { accountGroupIds, accountModel } = input
  const authorizedGroups = accountGroupIds
    .map(id => accountModel.accountGroups[id])
    .filter((group): group is AccountGroupRecord => Boolean(group))
    .sort((left, right) => (left.groupIndex ?? 0) - (right.groupIndex ?? 0))

  const toTarget = (group: AccountGroupRecord): DappAccountTarget => ({
    accountGroupId: group.id,
    accountGroupIndex: group.groupIndex ?? 0,
    keySourceId: accountModel.wallets[group.walletId]?.keySourceId,
  })

  const defaultGroup =
    authorizedGroups.find(group => group.id === input.defaultAccountGroupId) ??
    authorizedGroups.find(group => group.id === accountModel.selectedAccountGroupId) ??
    authorizedGroups[0]

  return {
    default: defaultGroup ? toTarget(defaultGroup) : null,
    targets: authorizedGroups.map(toTarget),
  }
}

/**
 * The account a dapp request runs on: the one it names (`requestedAccount`, by its CAIP-10 id
 * on `chainId` or by its address) among the session's, or, when it names none, the session's
 * default. Rejects with a `WalletRpcUnauthorizedError` when the session holds no such account.
 */
export async function resolveScopedDappAccount<TAccount>(
  scope: DappAccountScope,
  requestedAccount: string | undefined,
  chainId: ChainId,
  resolve: (target: DappAccountTarget) => Promise<TAccount>,
  addressOf: (account: TAccount) => string,
): Promise<{ account: TAccount; accountIdentifier: string }> {
  const candidates =
    requestedAccount === undefined ? (scope.default ? [scope.default] : []) : scope.targets

  for (const target of candidates) {
    const account = await resolve(target)
    const address = addressOf(account)
    const accountIdentifier = toCaip10AccountId(chainId, address)

    if (
      requestedAccount === undefined ||
      requestedAccount === accountIdentifier ||
      requestedAccount === address
    ) {
      return { account, accountIdentifier }
    }
  }

  throw new WalletRpcUnauthorizedError(
    requestedAccount ?? 'account',
    requestedAccount === undefined
      ? 'No authorized account is available for this session.'
      : `Account "${requestedAccount}" is not authorized for this session.`,
  )
}
