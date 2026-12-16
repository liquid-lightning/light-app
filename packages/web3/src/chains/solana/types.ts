import type {
  Commitment,
  Rpc,
  Signature,
  SolanaRpcApi,
  Transaction,
  TransactionWithLifetime,
} from '@solana/kit'

import type { Wallet } from '../../wallet/types'

export type SolanaTransaction = Transaction & TransactionWithLifetime

/** What every Solana connector provides; the wallet-standard signing surface. */
export type SolanaSigner = {
  signMessage: (message: Uint8Array) => Promise<Uint8Array>
  /** Resolves with the base58 transaction signature once broadcast. */
  signAndSendTransaction: (transaction: SolanaTransaction) => Promise<string>
}

/** A Solana network with its RPC endpoints, e.g. an AppKit network. */
export type SolanaNetwork = {
  id: string | number
  rpcUrls: { default: { http: readonly string[] } }
}

export type SolanaSendOptions = {
  /** Called with the signature once the wallet broadcasts. */
  onSent?: (signature: Signature) => void | Promise<void>
  /** Level to wait for before resolving; `confirmed` by default. */
  commitment?: Commitment
  /** Stops waiting for confirmation; 90 seconds by default. */
  timeoutMs?: number
  signal?: AbortSignal
}

export type SolanaWallet = Wallet<SolanaSigner> & {
  /** RPC client of the connected network, or of the first configured one. */
  getRpc: () => Rpc<SolanaRpcApi>
  signMessage: (message: Uint8Array) => Promise<Uint8Array>
  /** Signs, sends, and resolves once the transaction reaches `commitment`. */
  sendTransaction: (
    transaction: SolanaTransaction,
    options?: SolanaSendOptions,
  ) => Promise<Signature>
}
