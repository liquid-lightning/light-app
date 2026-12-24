import { WALLET_RPC_ERROR_REASONS, WalletRpcInvalidParamsError } from '../wallet-rpc/errors'
import type { AccountGroupRecord } from './account-registry/model/account-group'
import type { AccountModelState } from './account-registry/model/account-model'
import type { AccountGroupId } from './account-registry/model/identifiers'
import { defaultAccountGroupName } from './account-registry/operations/createNextAccountGroup'

/** What a call naming an account group the wallet does not have (or no longer has) rejects with. */
export function unknownAccountGroupError(
  accountGroupId: AccountGroupId,
): WalletRpcInvalidParamsError {
  return new WalletRpcInvalidParamsError(
    'Unknown account.',
    { accountGroupId },
    WALLET_RPC_ERROR_REASONS.UNKNOWN_ACCOUNT_GROUP,
  )
}

/** The account group `accountGroupId` of the wallet; throws `unknownAccountGroupError` without one. */
export function requireAccountGroup(
  accountModel: AccountModelState,
  accountGroupId: AccountGroupId,
): AccountGroupRecord {
  const group = accountModel.accountGroups[accountGroupId]

  if (!group) throw unknownAccountGroupError(accountGroupId)

  return group
}

/** The account a dapp request runs on, as its confirmation names it. */
export type ConfirmationAccount = {
  /** Its name; two recovery phrases may each have one of the same name. */
  account: string
  /** Absent only where the account has no group to look up. */
  accountGroupId?: AccountGroupId
}

export function confirmationAccountOf(
  accountModel: AccountModelState,
  accountGroupId: AccountGroupId | undefined,
  groupIndex: number,
): ConfirmationAccount {
  return {
    account: accountGroupName(accountModel, accountGroupId, groupIndex),
    ...(accountGroupId !== undefined && { accountGroupId }),
  }
}

/** The account group's name as the person knows it; its default name when it has none. */
export function accountGroupName(
  accountModel: AccountModelState,
  accountGroupId: AccountGroupId | undefined,
  groupIndex: number,
): string {
  const group =
    accountGroupId === undefined ? undefined : accountModel.accountGroups[accountGroupId]

  return group?.name ?? defaultAccountGroupName(groupIndex)
}
