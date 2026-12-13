import type { AccountGroupRecord } from '../../../accounts/account-registry/model/account-group'
import type { AccountModelState } from '../../../accounts/account-registry/model/account-model'
import type { AccountGroupId, ChainId } from '../../../accounts/account-registry/model/identifiers'
import { resolveChainAccount } from '../../../accounts/account-registry/operations/resolveChainAccount'
import type { KeyManagerState, UpdateKeyManagerState } from '../../../key-manager/types'
import { WalletRpcUnauthorizedError } from '../../../wallet-rpc/errors'
import type { LiquidChainRecord } from '../chains/LiquidChainRecord'
import { scopedAccountIdentifier } from '../domain/scopedAccountIdentifier'
import type { LiquidWalletAccount, LiquidWalletBackend } from './backends/LiquidWalletBackend'
import type { LiquidDappAccountScope, LiquidDappAccountTarget } from './LiquidRpcContext'

export type { LiquidDappAccountScope, LiquidDappAccountTarget }

export type LiquidDappAccountResolution = {
  accountScope?: LiquidDappAccountScope
  chain: LiquidChainRecord
  keyManagerState: KeyManagerState
  updateKeyManagerState?: UpdateKeyManagerState
  walletBackend: LiquidWalletBackend
}

export async function resolveDappAccount(
  context: LiquidDappAccountResolution,
  requestedAccountIdentifier?: string,
): Promise<LiquidWalletAccount> {
  const { accountScope, chain, keyManagerState, updateKeyManagerState, walletBackend } = context

  if (!accountScope) {
    return walletBackend.resolveAccount({ chain, keyManagerState, updateKeyManagerState })
  }

  const target = requestedAccountIdentifier
    ? accountScope.resolve(requestedAccountIdentifier)
    : accountScope.default

  if (!target) {
    throw new WalletRpcUnauthorizedError(
      requestedAccountIdentifier ?? 'account',
      requestedAccountIdentifier
        ? `Account "${requestedAccountIdentifier}" is not authorized for this session.`
        : 'No authorized account is available for this session.',
    )
  }

  const account = await walletBackend.resolveAccount({
    accountGroupId: target.accountGroupId,
    accountGroupIndex: target.accountGroupIndex,
    chain,
    keySourceId: target.keySourceId,
    keyManagerState,
    updateKeyManagerState,
  })

  return {
    ...account,
    accountIdentifier: scopedAccountIdentifier(account.accountIdentifier, accountScope.origin),
  }
}

export function buildLiquidDappAccountScope(input: {
  accountGroupIds: readonly string[]
  accountModel: AccountModelState
  chainId: ChainId
  origin: string
}): LiquidDappAccountScope {
  const { accountGroupIds, accountModel, chainId, origin } = input

  const authorizedGroups = [
    ...accountGroupIds
      .map(id => accountModel.accountGroups[id as AccountGroupId])
      .filter((group): group is AccountGroupRecord => Boolean(group)),
  ].sort((left, right) => (left.groupIndex ?? 0) - (right.groupIndex ?? 0))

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
    origin,
    resolve: accountIdentifier => {
      const group = authorizedGroups.find(candidate => {
        const chainAccount = resolveChainAccount({
          accountGroupId: candidate.id,
          accountModel,
          chainId,
        })

        return (
          chainAccount !== null &&
          scopedAccountIdentifier(chainAccount.accountIdentifier, origin) === accountIdentifier
        )
      })

      return group ? toTarget(group) : null
    },
  }
}
