import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import { hasKind } from '../shared/guards'

export const DAPP_CONNECT_CONFIRMATION_KIND = 'dappConnect'

export type DappConnectAccount = {
  id: AccountGroupId
  isConnected: boolean
  isCurrent: boolean
  name: string
}

export type DappConnectConfirmationData = {
  /** The connectable (not hidden) account groups, in group order. */
  accounts: DappConnectAccount[]
  chains: string[]
  kind: typeof DAPP_CONNECT_CONFIRMATION_KIND
  methods: string[]
  networks: string[]
  origin: string
}

/** What the connect page answers with; without it, the selected account and no silent reads. */
export type DappConnectResult = {
  grantedAccountGroupIds: AccountGroupId[]
  grantedMethods: string[]
}

export function isDappConnectConfirmationData(data: unknown): data is DappConnectConfirmationData {
  return hasKind(data, DAPP_CONNECT_CONFIRMATION_KIND)
}

export const DAPP_ADD_CHAIN_CONFIRMATION_KIND = 'dappAddChain'

export type DappAddChainConfirmationData = {
  backendUrl: string
  explorerUrl?: string
  kind: typeof DAPP_ADD_CHAIN_CONFIRMATION_KIND
  name: string
  network: string
  origin: string
  /** The backend learns the account's extended public key, not only the addresses it looks up. */
  waterfalls: boolean
}

export function isDappAddChainConfirmationData(
  data: unknown,
): data is DappAddChainConfirmationData {
  return hasKind(data, DAPP_ADD_CHAIN_CONFIRMATION_KIND)
}

export const DAPP_SWITCH_CHAIN_CONFIRMATION_KIND = 'dappSwitchChain'

export type DappSwitchChainConfirmationData = {
  chainId: string
  chainName: string
  kind: typeof DAPP_SWITCH_CHAIN_CONFIRMATION_KIND
  origin: string
}

export function isDappSwitchChainConfirmationData(
  data: unknown,
): data is DappSwitchChainConfirmationData {
  return hasKind(data, DAPP_SWITCH_CHAIN_CONFIRMATION_KIND)
}
