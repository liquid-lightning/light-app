import type {
  Account,
  Chain,
  Hash,
  PublicClient,
  TransactionReceipt,
  Transport,
  WalletClient,
} from 'viem'

import type { Wallet } from '../../wallet/types'

/** What every EVM connector provides: a viem wallet client with an account. */
export type EvmSigner = WalletClient<Transport, Chain, Account>

export type EvmTransactionRequest = Parameters<EvmSigner['sendTransaction']>[0]

export type EvmSendOptions = {
  /** Called with the hash once the wallet broadcasts, before mining. */
  onSent?: (hash: Hash) => void | Promise<void>
}

export type EvmWallet = Wallet<EvmSigner> & {
  /** Read client for `chainId`, defaulting to the connected or first network. */
  getPublicClient: (chainId?: number) => PublicClient
  /** Sends through the active connector and resolves with a successful receipt. */
  sendTransaction: (
    request: EvmTransactionRequest,
    options?: EvmSendOptions,
  ) => Promise<TransactionReceipt>
  /** Resolves with the receipt; rejects with `EvmTransactionRevertedError`. */
  waitForReceipt: (hash: Hash, options?: { chainId?: number }) => Promise<TransactionReceipt>
}
