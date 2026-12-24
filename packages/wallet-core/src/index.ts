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
export { isRecoveryPhraseExistsError, RecoveryPhraseExistsError } from './accounts/errors'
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

// Chain families
export { CHAIN_FAMILIES } from './chains/families'
export type { ChainFamily, ChainFamilyModels, FamilyDetails } from './chains/families'

// Wallet flows, the same on every family
export type * from './wallet/types'
export { DEFAULT_FEE_SPEED, FEE_SPEEDS } from './wallet/feeSpeeds'
export type { FeeSpeed, FeeSpeedChoice, SpeedRate } from './wallet/feeSpeeds'
export { SEND_TRANSFER_ACTION, SIGN_TRANSACTION_ACTION } from './wallet/activityActions'

// Chains
export type * from './chains/types'
export type { ChainDraftOf, ChainId, ChainRecord, ChainRecordOf } from './chains/ChainRecord'
export { explorerPageUrl, explorerTxUrl } from './chains/explorer'
export { isTestChain } from './chains/mainChains'
export { ChainSettingsError, isChainSettingsError } from './chains/errors'
export type { ChainSettingsErrorCode } from './chains/errors'
export type { LiquidWalletRpcMethod } from '@repo/wallet-rpc'
export { LIGHTNING_WALLET_RPC_METHODS, type LightningWalletRpcMethod } from '@repo/wallet-rpc'
export {
  isBuiltInLiquidChainId,
  LIQUID_MAINNET_CHAIN_ID,
  LIQUID_TESTNET_CHAIN_ID,
} from './chains/liquid/domain/LiquidChain'
export {
  LIQUID_CHAIN_BACKENDS,
  LIQUID_FAMILY,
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
export type { LiquidAssetMetadata } from './chains/liquid/domain/LiquidAsset'
export {
  BITCOIN_FAMILY,
  BITCOIN_NETWORK_KINDS,
  isBuiltInBitcoinChainId,
} from './chains/bitcoin/chains/BitcoinChainRecord'
export type {
  BitcoinChainRecord,
  BitcoinChainSettings,
  BitcoinNetworkKind,
} from './chains/bitcoin/chains/BitcoinChainRecord'
export { createCustomBitcoinChainRecord } from './chains/bitcoin/chains/createBuiltInBitcoinChains'
export { BITCOIN_NATIVE_ASSET } from './chains/bitcoin/domain/BitcoinAsset'
export { BITCOIN_FEE_SPEED_BLOCKS } from './chains/bitcoin/domain/feeSpeeds'
export { LIQUID_FEE_SPEED_BLOCKS } from './chains/liquid/application/feeSpeeds'

// Holdings: what an account holds, wherever its money is
export { HOLDING_SOURCES } from './holdings/contract'
export type {
  AccountHoldings,
  Holding,
  HoldingAction,
  HoldingPosition,
  HoldingSource,
  HoldingsChain,
  HoldingsService,
  HoldingsSourceState,
} from './holdings/contract'

// Presentation helpers
export { formatUnits, hostOf, parseUnits } from './shared/formatters'

// Confirmations
export type {
  ConfirmationDecision,
  ConfirmationOutcome,
  ConfirmationReceipt,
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
  BITCOIN_SEND_TRANSFER_CONFIRMATION_KIND,
  isBitcoinSendTransferConfirmationData,
} from './chains/bitcoin/application/methods/sendTransfer'
export type { BitcoinSendTransferConfirmationData } from './chains/bitcoin/application/methods/sendTransfer'
export {
  BITCOIN_SIGN_PSBT_CONFIRMATION_KIND,
  isBitcoinSignPsbtConfirmationData,
} from './chains/bitcoin/application/methods/signPsbt'
export type {
  BitcoinPsbtReview,
  BitcoinSignPsbtConfirmationData,
} from './chains/bitcoin/application/methods/signPsbt'
export {
  BITCOIN_SIGN_MESSAGE_CONFIRMATION_KIND,
  isBitcoinSignMessageConfirmationData,
} from './chains/bitcoin/application/methods/signMessage'
export type { BitcoinSignMessageConfirmationData } from './chains/bitcoin/application/methods/signMessage'
export {
  BITCOIN_GET_ACCOUNT_ADDRESSES_CONFIRMATION_KIND,
  isBitcoinGetAccountAddressesConfirmationData,
} from './chains/bitcoin/application/methods/getAccountAddresses'
export type { BitcoinGetAccountAddressesConfirmationData } from './chains/bitcoin/application/methods/getAccountAddresses'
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
export {
  isLightningMakeInvoiceConfirmationData,
  isLightningPaymentReceipt,
  isLightningPayInvoiceConfirmationData,
  isLightningSignMessageConfirmationData,
  LIGHTNING_MAKE_INVOICE_CONFIRMATION_KIND,
  LIGHTNING_PAY_INVOICE_CONFIRMATION_KIND,
  LIGHTNING_SIGN_MESSAGE_CONFIRMATION_KIND,
} from './lightning/dapps/confirmation'
export type {
  LightningMakeInvoiceConfirmationData,
  LightningPaymentReceiptData,
  LightningPayInvoiceConfirmationData,
  LightningSignMessageConfirmationData,
} from './lightning/dapps/confirmation'
export type { KnownAsset } from './chains/liquid/application/confirmationFacts'
export type { KnownAssets } from './shared/ShownAsset'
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
export type { LightningService } from './lightning/createLightningService'
export { LIGHTNING_LABEL_ORIGIN } from './lightning/contract'
export { isLiveChannel } from './lightning/channels'
export type {
  AllFunds,
  AssetReadiness,
  ChannelCloseCause,
  ChannelSide,
  CloseChannelInput,
  CloseChannelReview,
  CreateInvoiceInput,
  FaucetClaim,
  FaucetClaimResult,
  FeeBalanceSource,
  FeeBalanceTopUpInput,
  InvoiceOptions,
  LightningActivityItem,
  LightningActivityOptions,
  LightningAsset,
  LightningAvailability,
  LightningBalances,
  LightningBolt12Payment,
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
  LightningNodeActivity,
  LightningNodeHistoryEntry,
  LightningNodeInfo,
  LightningNodeTransaction,
  LightningOperation,
  LightningOperationKind,
  LightningOperationStep,
  LightningOperationStepKind,
  LightningPaymentDetail,
  LightningPaymentStatus,
  LightningProviderClient,
  LightningScope,
  LightningStatus,
  LightningUtxo,
  LightningWalletAction,
  MoveOperationInput,
  Msat,
  NodeFeeRate,
  NodeMoveInput,
  NodeSendInput,
  NodeTransactionLine,
  OnChainMoveResult,
  OpenChannelInput,
  OpenChannelPlan,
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
  TrackedIo,
  UtxoStatus,
  WithdrawReview,
} from './lightning/contract'
export { isLightningError, isLightningOutcomeUnknown, LightningError } from './lightning/errors'
export type { LightningErrorCode } from './lightning/errors'
export type { MergedActivityItem, MergedActivityPage } from './lightning/activityMerge'
export type { EmberEndpointData, LightningSetup } from './lightning/providers/ember/emberTypes'
export { MSAT_PER_BASE_UNIT } from './lightning/msat'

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
export { TransactionRefusedError } from './wallet/sentTransactions'
