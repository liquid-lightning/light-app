// Composition
export { createWalletCore } from './createWalletCore'
export type { CreateWalletCoreInput, WalletCore } from './createWalletCore'
export type * from './ports'

// Session
export type {
  AutoLockMinutes,
  WalletSession,
  WalletSessionCreateInput,
  WalletSessionStatus,
} from './wallet-session/types'
export { isSecureVaultError, SecureVaultError } from './vault/errors'
export type { SecureVaultErrorCode } from './vault/errors'

// Accounts
export type * from './accounts/types'
export type { AccountGroupRecord } from './accounts/account-registry/model/account-group'
export type {
  AccountGroupId,
  KeySourceId,
  WalletId,
} from './accounts/account-registry/model/identifiers'
export { keyManagerSecretMaterial } from './key-manager/secret-material'
export { pendingTransfersStorageKey } from './accounts/pending-transfers/pendingTransfersStore'
export type {
  PendingTransfer,
  PendingTransfersStore,
} from './accounts/pending-transfers/pendingTransfersStore'

// Chains
export type * from './chains/types'
export type { ChainGroupId, ChainId, ChainRecord } from './chains/ChainRecord'
export type * from './chains/PortfolioView'
export {
  isBuiltInLiquidChainId,
  LIQUID_MAINNET_CHAIN_ID,
  LIQUID_REGTEST_CHAIN_ID,
  LIQUID_TESTNET_CHAIN_ID,
} from './chains/liquid/domain/LiquidChain'
export {
  LIQUID_CHAIN_BACKENDS,
  LIQUID_CHAIN_GROUP_ID,
  LIQUID_NETWORK_KINDS,
  parseLiquidChainRecord,
} from './chains/liquid/chains/LiquidChainRecord'
export type {
  LiquidChainBackend,
  LiquidChainRecord,
  LiquidChainSettings,
  LiquidHttpHeader,
  LiquidNetworkKind,
} from './chains/liquid/chains/LiquidChainRecord'
export { createCustomLiquidChainRecord } from './chains/liquid/chains/createBuiltInLiquidChains'
export { isLiquidAssetMetadata } from './chains/liquid/domain/LiquidAsset'
export type { LiquidAssetMetadata } from './chains/liquid/domain/LiquidAsset'
export { liquidExplorerAssetUrl } from './chains/liquid/presentation/liquidExplorerAssetUrl'
export { liquidExplorerTxUrl } from './chains/liquid/presentation/liquidExplorerTxUrl'
export { LIQUID_SEND_TRANSFER_ACTION } from './chains/liquid/application/methods/sendTransfer'
export { LIQUID_SIGN_PSET_ACTION } from './chains/liquid/application/methods/signPset'
export {
  LIQUID_DEFAULT_TARGET_BLOCKS,
  LIQUID_FEE_TARGET_BLOCKS,
} from './chains/liquid/application/feeSpeeds'

// Presentation helpers
export { formatUnits, hostOf, parseUnits } from './shared/formatters'

// Errors the services reject with
export {
  WALLET_RPC_ERROR_CODES,
  WALLET_RPC_ERROR_REASONS,
  WalletRpcError,
  WalletRpcInvalidParamsError,
  WalletRpcResourceUnavailableError,
} from './wallet-rpc/errors'
export type { WalletRpcErrorCode, WalletRpcErrorReason } from './wallet-rpc/errors'
export { TransactionRefusedError } from './chains/liquid/adapters/lwk/wallet/sentTransactions'
