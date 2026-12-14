import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import { hasKind } from '../shared/guards'
import type { DappMethodDescriptor, DappRequester } from './contract'

export const DAPP_CONNECT_CONFIRMATION_KIND = 'dappConnect'

export type DappConnectAccount = {
  id: AccountGroupId
  isConnected: boolean
  isCurrent: boolean
  name: string
}

/** A chain the dapp asks for, with its family's methods the dapp asked for on it. */
export type DappConnectChain = {
  chainId: string
  familyId: string
  name: string
  methods: DappMethodDescriptor[]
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
  /** Per chain id: the methods allowed to run without asking (pre-approvable only). */
  preApproved: Record<string, string[]>
}

export function isDappConnectConfirmationData(data: unknown): data is DappConnectConfirmationData {
  return hasKind(data, DAPP_CONNECT_CONFIRMATION_KIND)
}

export const DAPP_SWITCH_CHAIN_CONFIRMATION_KIND = 'dappSwitchChain'

export type DappSwitchChainConfirmationData = {
  kind: typeof DAPP_SWITCH_CHAIN_CONFIRMATION_KIND
  requester: DappRequester
  chainId: string
  chainName: string
}

export function isDappSwitchChainConfirmationData(
  data: unknown,
): data is DappSwitchChainConfirmationData {
  return hasKind(data, DAPP_SWITCH_CHAIN_CONFIRMATION_KIND)
}
