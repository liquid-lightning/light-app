import type { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { AccountGroupRecord } from '../accounts/account-registry/model/account-group'
import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { DappConnectAccount } from './connectConfirmation'

export function listConnectableAccountGroups(
  accountModel: AccountModelState,
): AccountGroupRecord[] {
  return Object.values(accountModel.accountGroups)
    .filter(group => !group.hidden)
    .sort((left, right) => (left.groupIndex ?? 0) - (right.groupIndex ?? 0))
}

export function trySelectedAccountGroupId(
  registry: AccountRegistry,
  accountModel: AccountModelState,
): AccountGroupId | undefined {
  try {
    return registry.getSelectedAccountGroup(accountModel).id
  } catch {
    return undefined
  }
}

export function buildDappConnectAccounts(
  accountModel: AccountModelState,
  registry: AccountRegistry,
  connectedAccountGroupIds: readonly string[] = [],
): DappConnectAccount[] {
  const currentAccountGroupId = trySelectedAccountGroupId(registry, accountModel)
  const connectedSet = new Set(connectedAccountGroupIds)

  return listConnectableAccountGroups(accountModel).map(group => ({
    id: group.id,
    isConnected: connectedSet.has(group.id),
    isCurrent: group.id === currentAccountGroupId,
    name: group.name,
  }))
}

/** The account groups the origin's stored sessions hold, over every transport. */
export function connectedAccountGroupIdsForOrigin(
  accountModel: AccountModelState,
  origin: string,
): AccountGroupId[] {
  return [
    ...new Set(
      Object.values(accountModel.dappSessions)
        .filter(session => session.origin === origin)
        .flatMap(session => session.accountGroupIds),
    ),
  ]
}
