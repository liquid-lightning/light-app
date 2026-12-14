import { toCaip10AccountId } from '@repo/wallet-rpc'

import type { AccountGroupRecord } from '../../../accounts/account-registry/model/account-group'
import type { AccountModelState } from '../../../accounts/account-registry/model/account-model'
import type { AccountGroupId } from '../../../accounts/account-registry/model/identifiers'
import type { KeyManagerState, UpdateKeyManagerState } from '../../../key-manager/types'
import { WalletRpcUnauthorizedError } from '../../../wallet-rpc/errors'
import type { LiquidChainRecord } from '../chains/LiquidChainRecord'
import type { LiquidWalletAccount, LiquidWalletBackend } from './backends/LiquidWalletBackend'
import type { LiquidDappAccountScope, LiquidDappAccountTarget } from './LiquidRpcContext'

export type { LiquidDappAccountScope, LiquidDappAccountTarget }

/** The address a dapp knows an account by: its confidential address at index 0. */
const DAPP_ACCOUNT_ADDRESS_INDEX = 0

export type LiquidDappAccountResolution = {
  accountScope?: LiquidDappAccountScope
  chain: LiquidChainRecord
  keyManagerState: KeyManagerState
  updateKeyManagerState?: UpdateKeyManagerState
  walletBackend: LiquidWalletBackend
}

/** The account's address a dapp knows it by, per the bip122 CAIP-10 profile. */
export function liquidDappAccountAddress(
  walletBackend: Pick<LiquidWalletBackend, 'getAddress'>,
  account: LiquidWalletAccount,
): string {
  return walletBackend.getAddress(account, DAPP_ACCOUNT_ADDRESS_INDEX).address
}

/**
 * The account a request runs on: the wallet's own (no scope), or, for a dapp, the one it names
 * (by CAIP-10 account id or address) or else its default. A dapp sees the account by its CAIP-10
 * id.
 */
export async function resolveDappAccount(
  context: LiquidDappAccountResolution,
  requestedAccount?: string,
): Promise<LiquidWalletAccount> {
  const { accountScope, chain, keyManagerState, updateKeyManagerState, walletBackend } = context

  if (!accountScope) {
    return walletBackend.resolveAccount({ chain, keyManagerState, updateKeyManagerState })
  }

  const candidates =
    requestedAccount === undefined
      ? accountScope.default
        ? [accountScope.default]
        : []
      : accountScope.targets

  for (const target of candidates) {
    const account = await walletBackend.resolveAccount({
      accountGroupId: target.accountGroupId,
      accountGroupIndex: target.accountGroupIndex,
      chain,
      keySourceId: target.keySourceId,
      keyManagerState,
      updateKeyManagerState,
    })
    const address = liquidDappAccountAddress(walletBackend, account)
    const accountIdentifier = toCaip10AccountId(chain.id, address)

    if (
      requestedAccount === undefined ||
      requestedAccount === accountIdentifier ||
      requestedAccount === address
    ) {
      return { ...account, accountIdentifier }
    }
  }

  throw new WalletRpcUnauthorizedError(
    requestedAccount ?? 'account',
    requestedAccount === undefined
      ? 'No authorized account is available for this session.'
      : `Account "${requestedAccount}" is not authorized for this session.`,
  )
}

/** The session's account groups that are in the wallet, in group order; the selected one first. */
export function buildLiquidDappAccountScope(input: {
  accountGroupIds: readonly string[]
  accountModel: AccountModelState
}): LiquidDappAccountScope {
  const { accountGroupIds, accountModel } = input
  const authorizedGroups = accountGroupIds
    .map(id => accountModel.accountGroups[id as AccountGroupId])
    .filter((group): group is AccountGroupRecord => Boolean(group))
    .sort((left, right) => (left.groupIndex ?? 0) - (right.groupIndex ?? 0))

  const toTarget = (group: AccountGroupRecord): LiquidDappAccountTarget => ({
    accountGroupId: group.id,
    accountGroupIndex: group.groupIndex ?? 0,
    keySourceId: accountModel.wallets[group.walletId]?.keySourceId,
  })

  const defaultGroup =
    authorizedGroups.find(group => group.id === accountModel.selectedAccountGroupId) ??
    authorizedGroups[0]

  return {
    default: defaultGroup ? toTarget(defaultGroup) : null,
    targets: authorizedGroups.map(toTarget),
  }
}
