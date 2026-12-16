import type { ReadableStore } from '../store'

/** CAIP-2 chain reference: numeric for EVM, a genesis hash for Solana/Bitcoin. */
export type ChainId = number | string

export type ConnectedAccount = {
  status: 'connected'
  address: string
  chainId: ChainId | undefined
}

export type ConnectorSnapshot =
  | ConnectedAccount
  | {
      /** `initializing` lasts until the connector has restored a previous session. */
      status: 'initializing' | 'disconnected' | 'connecting' | 'reconnecting'
      address: undefined
      chainId: ChainId | undefined
    }

export type ConnectOptions = {
  /** Aborting stops a pending connection and rejects with the signal's reason. */
  signal?: AbortSignal
}

/**
 * One way to obtain an account and a signer for a chain: a wallet modal, an
 * injected extension, a hardware device, a local key. `TSigner` is the chain's
 * signer contract, so every connector of a chain plugs into the same logic.
 */
export type WalletConnector<TSigner> = ReadableStore<ConnectorSnapshot> & {
  /** Stable id used to pick this connector, e.g. `appkit` or `private-key`. */
  id: string
  /** Resolves with the connected account; a connected connector resolves at once. */
  connect: (options?: ConnectOptions) => Promise<ConnectedAccount>
  disconnect: () => Promise<void>
  /** Resolves once the account is on `chainId`. */
  switchNetwork: (chainId: ChainId) => Promise<void>
  /** Signer of the connected account; rejects with `WalletNotConnectedError`. */
  getSigner: () => Promise<TSigner>
}

export type ConnectedWallet = ConnectedAccount & { connectorId: string }

export type WalletSnapshot =
  | ConnectedWallet
  | (Exclude<ConnectorSnapshot, ConnectedAccount> & {
      connectorId: string | undefined
    })

/** A chain's wallet: one active connector out of several configured ones. */
export type Wallet<TSigner> = ReadableStore<WalletSnapshot> & {
  connectors: readonly WalletConnector<TSigner>[]
  /**
   * Connects through `connectorId`, the first configured connector by default.
   * Another connected connector is disconnected first: one account at a time.
   */
  connect: (connectorId?: string, options?: ConnectOptions) => Promise<ConnectedWallet>
  disconnect: () => Promise<void>
  switchNetwork: (chainId: ChainId) => Promise<void>
  /** Signer of the active connector; rejects with `WalletNotConnectedError`. */
  getSigner: () => Promise<TSigner>
  /** The connected wallet, or throws `WalletNotConnectedError`. */
  requireConnected: () => ConnectedWallet
}
