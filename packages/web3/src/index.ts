// Framework- and chain-free surface. Chain wallets and their connectors live
// behind `@repo/web3/evm|solana|bitcoin`, React bindings behind `/react`.
export { createAppKitConnector } from './appkit/create-appkit-connector'
export { WalletModalClosedError } from './appkit/errors'
export type { AppKitClient, AppKitNamespace } from './appkit/types'
export { createTransactionFlow } from './flows/transaction/create-transaction-flow'
export { TransactionFlowBusyError, TransactionFlowCancelledError } from './flows/transaction/errors'
export type {
  TransactionFlow,
  TransactionFlowOptions,
  TransactionFlowSnapshot,
  TransactionStep,
  TransactionStepStatus,
} from './flows/transaction/types'
export type { ReadableStore } from './store'
export { createWallet } from './wallet/create-wallet'
export {
  NetworkNotConfiguredError,
  UnknownConnectorError,
  WalletNotConnectedError,
} from './wallet/errors'
export type {
  ChainId,
  ConnectedAccount,
  ConnectedWallet,
  ConnectOptions,
  ConnectorSnapshot,
  Wallet,
  WalletConnector,
  WalletSnapshot,
} from './wallet/types'
