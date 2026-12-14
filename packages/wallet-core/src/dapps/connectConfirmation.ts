import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import { hasKind } from '../shared/guards'
import type { DappRequester } from './contract'

export const DAPP_CONNECT_CONFIRMATION_KIND = 'dappConnect'

export type DappConnectAccount = {
  id: AccountGroupId
  isConnected: boolean
  isCurrent: boolean
  name: string
}

/** A method of a chain group's registry; `read` = may run without asking. */
export type DappMethod = { id: string; read: boolean }

/** A chain the dapp asks for, with the methods it asked for that its chain group serves. */
export type DappConnectChain = {
  chainId: string
  chainGroupId: string
  name: string
  methods: DappMethod[]
}

export type DappConnectConfirmationData = {
  kind: typeof DAPP_CONNECT_CONFIRMATION_KIND
  requester: DappRequester
  /** The connectable (not hidden) account groups, in group order. */
  accounts: DappConnectAccount[]
  chains: DappConnectChain[]
}

/** What the connect page answers with; without it, the selected account and no silent reads. */
export type DappConnectResult = {
  grantedAccountGroupIds: AccountGroupId[]
  /** Per chain id: the read methods allowed to run without asking. */
  preApproved: Record<string, string[]>
}

export function isDappConnectConfirmationData(data: unknown): data is DappConnectConfirmationData {
  return hasKind(data, DAPP_CONNECT_CONFIRMATION_KIND)
}
