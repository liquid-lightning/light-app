import type { ChainId } from './types'

/** An operation needs a connected wallet and there is none. */
export class WalletNotConnectedError extends Error {
  override name = 'WalletNotConnectedError'
  /** CAIP-2 namespace of the wallet, e.g. `eip155`. */
  readonly namespace: string

  constructor(namespace: string) {
    super(`No wallet connected for "${namespace}"`)
    this.namespace = namespace
  }
}

/** `connect` was called with an id no configured connector has. */
export class UnknownConnectorError extends Error {
  override name = 'UnknownConnectorError'
  readonly connectorId: string

  constructor(connectorId: string) {
    super(`No connector with id "${connectorId}"`)
    this.connectorId = connectorId
  }
}

/** The requested network is not among the configured ones. */
export class NetworkNotConfiguredError extends Error {
  override name = 'NetworkNotConfiguredError'
  readonly chainId: ChainId | undefined

  constructor(chainId: ChainId | undefined) {
    super(`Network "${String(chainId)}" is not configured`)
    this.chainId = chainId
  }
}
