import type { AccountGroupRecord } from './account-registry/model/account-group'
import type { AccountGroupId, WalletId } from './account-registry/model/identifiers'

/** A wallet (one recovery phrase) as the app lists it. */
export type WalletSummary = {
  id: WalletId
  createdAt: number
  /** Added from another recovery phrase, not the device's first one. */
  imported: boolean
}

export type AccountsState = {
  accountGroups: AccountGroupRecord[]
  selectedAccountGroupId: AccountGroupId
  wallets: WalletSummary[]
}

export type SetSelectedAccountInput = {
  accountGroupId: AccountGroupId
}

export type RenameAccountInput = {
  accountGroupId: AccountGroupId
  name: string
}

export type CreateAccountInput = {
  /** The wallet whose next account is derived. */
  walletId: WalletId
  name?: string
}

export type ImportAccountInput = {
  mnemonic: string
  name?: string
}

export type RemoveAccountInput = {
  accountGroupId: AccountGroupId
}

export type RemoveWalletInput = {
  walletId: WalletId
}

/** The app re-authenticates (local auth) before calling; no wallet passphrase exists. */
export type RevealRecoveryPhraseInput = {
  walletId: WalletId
}

export type RecoveryPhrase = {
  phrase: string
}

export type HeldTransaction = {
  action: string
  at: number
  holding: { amountSats: string; rawAssetId: string }[]
  origin: string
  txid: string
}

export type ReceiveAddress = {
  address: string
  index: number
  explicit: string
}

export type TransferFee = {
  feeRateSatsPerKvb: number
  feeSats: string
}

export type TransferQuote = TransferFee & {
  amount: string
  targetBlocks: number
}

export type SendTransferInput = {
  amount: string
  fee?: TransferFee
  /**
   * One per transfer the user confirms: a repeat with a key in flight or already sent resolves to
   * that send instead of paying again.
   */
  idempotencyKey: string
  rawAssetId?: string
  recipientAddress: string
  sendAll?: boolean
}

export type InspectTransferInput = Omit<SendTransferInput, 'fee' | 'idempotencyKey'>

/** A recipient address as a transfer would read it: `address` is its normalized form. */
export type ParseAddressResult =
  | { address: string; isConfidential: boolean; status: 'valid' }
  | { status: 'invalid' }
  | { status: 'wrong-network' }

export type EstimateMaxSendInput = {
  rawAssetId?: string
  recipientAddress: string
}

export type EstimateMaxSendResult = {
  feeSats: string
  maxAmount: string
}

export type TransferReview = {
  amount: string
  assetId: string
  quotes: TransferQuote[]
  recipientAddress: string
  recipientConfidential: boolean
}

export type SendTransferResult = {
  txid: string
}

/**
 * The step of a send a `WalletRpcError` from `sendTransfer` came from (its `data.stage`). A
 * `broadcast` failure other than a `TransactionRefusedError` may have reached the network: a
 * retry with the same idempotency key sends that same transaction again.
 */
export type SendTransferStage = 'broadcast' | 'build' | 'sign'

export type PortfolioAsset = {
  amountSats: string
  decimals: number
  isNative: boolean
  metadata: unknown
  name: string
  rawAssetId: string
  symbol: string
}

export type PortfolioUtxo = {
  address: string
  amountSats: string
  confidential: boolean
  rawAssetId: string
  scriptPubKey: string
  spendable: boolean
  txid: string
  txOut: string
  vout: number
}

export type PortfolioData = {
  assets: PortfolioAsset[]
  utxos: PortfolioUtxo[]
}

export type ActivityEntry = {
  /** Signed: what the transaction added to or took from this account, per asset. */
  changes: { amountSats: string; rawAssetId: string }[]
  feeSats: string
  label?: { action: string; origin: string }
  timestamp: number | null
  txid: string
}

export type ActivityPage = {
  items: ActivityEntry[]
  nextCursor: string | null
}

export type GetActivityInput = {
  cursor: string | null
  rawAssetId: string | null
}

export type PortfolioSnapshot = {
  data: PortfolioData | null
  error: string | null
  isSyncing: boolean
  syncedAt: number | null
}
