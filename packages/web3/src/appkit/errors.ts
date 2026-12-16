import type { AppKitNamespace } from './types'

/**
 * The user closed the AppKit modal without connecting. An expected outcome of
 * the interaction, not an incident.
 */
export class WalletModalClosedError extends Error {
  override name = 'WalletModalClosedError'
  readonly namespace: AppKitNamespace

  constructor(namespace: AppKitNamespace) {
    super(`Connect modal for "${namespace}" closed without a connection`)
    this.namespace = namespace
  }
}
