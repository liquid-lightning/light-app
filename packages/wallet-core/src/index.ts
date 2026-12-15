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
export { ChainSettingsError, isChainSettingsError } from './chains/errors'
export type { ChainSettingsErrorCode } from './chains/errors'
export type { LiquidWalletRpcMethod } from '@repo/wallet-rpc'
export type * from './chains/PortfolioView'
export {
  isBuiltInLiquidChainId,
  LIQUID_MAINNET_CHAIN_ID,
  LIQUID_TESTNET_CHAIN_ID,
} from './chains/liquid/domain/LiquidChain'
export {
  LIQUID_CHAIN_BACKENDS,
  LIQUID_CHAIN_GROUP_ID,
  LIQUID_NETWORK_KINDS,
  parseLiquidChainDraft,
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

// Confirmations
export type {
  ConfirmationDecision,
  ConfirmationOutcome,
  ConfirmationRequest,
} from './wallet-rpc/confirmation'
export type { TransactionReceiptData } from './shared/TransactionReceipt'
export type { ActiveConfirmation, Confirmations } from './confirmations/createConfirmationQueue'
export {
  isSignPsetConfirmationData,
  SIGN_PSET_CONFIRMATION_KIND,
} from './chains/liquid/application/methods/signPset/confirmation'
export type { SignPsetConfirmationData } from './chains/liquid/application/methods/signPset/confirmation'
export {
  isProcessCtConfirmationData,
  PROCESS_CT_CONFIRMATION_KIND,
} from './chains/liquid/application/methods/processConfidentialTransaction/confirmation'
export type { ProcessCtConfirmationData } from './chains/liquid/application/methods/processConfidentialTransaction/confirmation'
export {
  isSendTransferConfirmationData,
  SEND_TRANSFER_CONFIRMATION_KIND,
} from './chains/liquid/application/methods/sendTransfer/confirmation'
export type { SendTransferConfirmationData } from './chains/liquid/application/methods/sendTransfer/confirmation'
export {
  isSignMessageConfirmationData,
  SIGN_MESSAGE_CONFIRMATION_KIND,
} from './chains/liquid/application/methods/signMessage/confirmation'
export type { SignMessageConfirmationData } from './chains/liquid/application/methods/signMessage/confirmation'
export {
  isSignIdentityConfirmationData,
  SIGN_IDENTITY_CONFIRMATION_KIND,
} from './chains/liquid/application/methods/signIdentity/confirmation'
export type { SignIdentityConfirmationData } from './chains/liquid/application/methods/signIdentity/confirmation'
export {
  IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND,
  isIdentityPublicKeyConfirmationData,
} from './chains/liquid/application/methods/getIdentityPublicKey/confirmation'
export type { IdentityPublicKeyConfirmationData } from './chains/liquid/application/methods/getIdentityPublicKey/confirmation'
export {
  IDENTITY_SHARED_KEY_CONFIRMATION_KIND,
  isIdentitySharedKeyConfirmationData,
} from './chains/liquid/application/methods/getIdentitySharedKey/confirmation'
export type { IdentitySharedKeyConfirmationData } from './chains/liquid/application/methods/getIdentitySharedKey/confirmation'
export type { KnownAsset } from './chains/liquid/application/confirmationFacts'
export type { KnownAssets } from './shared/ShownAsset'
export type { SendReviewData } from './shared/SendReview'
export { fingerprintOf, readableText } from './chains/liquid/application/methods/identityFacts'
export {
  SignatureScope,
  type SignatureScopeFacts,
} from './chains/liquid/application/methods/signPset/SignatureScope'

// Dapps
export type {
  DappNotification,
  DappProvider,
  DappRequest,
  DappRequestContext,
  DappRequestResult,
  DappRequester,
} from './dapps/contract'
export {
  DAPP_CONNECT_CONFIRMATION_KIND,
  isDappConnectConfirmationData,
} from './dapps/connectConfirmation'
export type {
  DappConnectAccount,
  DappConnectChain,
  DappConnectConfirmationData,
  DappConnectResult,
  DappMethod,
} from './dapps/connectConfirmation'
export type { ConnectedDappChain, ConnectedDappView, DappSessions } from './dapps/dappSessions'

// Lightning
export {
  ASSET_CHANNEL_MIN_FEE_BALANCE,
  type LightningService,
} from './lightning/createLightningService'
export { LIGHTNING_LABEL_ORIGIN } from './lightning/contract'
export type {
  AllFunds,
  AssetReadiness,
  ChannelCloseCause,
  ChannelSide,
  CloseChannelResult,
  CreateInvoiceInput,
  FaucetClaim,
  FaucetClaimResult,
  FeeBalanceTopUpInput,
  InspectWithdrawInput,
  InvoiceOptions,
  LightningActivityItem,
  LightningActivityOptions,
  LightningAsset,
  LightningAvailability,
  LightningBalances,
  LightningChannel,
  LightningChannels,
  LightningChannelState,
  LightningClosedChannel,
  LightningCustody,
  LightningFailure,
  LightningFaucet,
  LightningFeeBalance,
  LightningInvoice,
  LightningInvoiceStatus,
  LightningNodeInfo,
  LightningNodeTransaction,
  LightningPaymentDetail,
  LightningPaymentStatus,
  LightningProviderClient,
  LightningScope,
  LightningStatus,
  LightningUtxo,
  LightningWalletAction,
  Msat,
  NodeFeeRate,
  NodeSendInput,
  OnChainMoveResult,
  OpenChannelInput,
  PayableRequest,
  PaymentInput,
  PaymentInputInvalidReason,
  PaymentQuote,
  PaymentResult,
  PayInput,
  PayOptions,
  QuotePaymentInput,
  Readiness,
  RouteCheck,
  RouteCheckInput,
  SwapService,
  TopUpInput,
  UtxoStatus,
  WithdrawInput,
  WithdrawReview,
} from './lightning/contract'
export { isLightningError, isLightningOutcomeUnknown, LightningError } from './lightning/errors'
export type { LightningErrorCode } from './lightning/errors'
export type { MergedActivityItem, MergedActivityPage } from './lightning/activityMerge'
export type { LightningSetup } from './chains/liquid/lightning/createLiquidChainGroupLightning'
export type { EmberEndpointData } from './lightning/ember/emberTypes'
export { MSAT_PER_BASE_UNIT, msatToBaseUnits } from './chains/liquid/lightning/units'

// Errors the services reject with
export {
  WALLET_RPC_ERROR_CODES,
  WALLET_RPC_ERROR_REASONS,
  WalletRpcError,
  WalletRpcInvalidParamsError,
  WalletRpcResourceUnavailableError,
  WalletRpcUserRejectedError,
} from './wallet-rpc/errors'
export type { WalletRpcErrorCode, WalletRpcErrorReason } from './wallet-rpc/errors'
export { TransactionRefusedError } from './chains/liquid/adapters/lwk/wallet/sentTransactions'
