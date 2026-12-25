import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainId } from '../chains/ChainRecord'
import type { ChainFamily, WithFamilyDetails } from '../chains/families'
import type { FeeSpeed } from './feeSpeeds'

/**
 * A CAIP-19 asset id, `<chainId>/<namespace>:<reference>`: `<chainId>/elip144:<hex>` on Liquid,
 * `<chainId>/slip44:0` for a chain's own coin.
 */
export type AssetId = string

/** One account on one chain: every wallet and portfolio operation names it. */
export type WalletScope = {
  accountGroupId: AccountGroupId
  chainId: ChainId
}

/** What a transaction moved for this account in one asset: signed, in the asset's base units. */
export type AssetChange = {
  amount: string
  assetId: AssetId
}

/** Which dapp, or which wallet feature, a transaction was made for. */
export type TransactionNote = { action: string; origin: string }

/** A transaction signed for a dapp and not yet seen on chain: its coins stay held. */
export type HeldTransaction = TransactionNote & {
  at: number
  holding: AssetChange[]
  txid: string
}

export type ReceiveAddress<F extends ChainFamily = ChainFamily> = WithFamilyDetails<
  { address: string; index: number },
  'receiveDetails',
  F
>

/** A fee one transfer would pay: `fee` in the base units of the chain's fee asset. */
export type TransferFee<F extends ChainFamily = ChainFamily> = WithFamilyDetails<
  { fee: string; speed: FeeSpeed },
  'feeDetails',
  F
>

/** A transfer quoted at one speed: `amount` is what it moves (for a send-all, after the fee). */
export type TransferQuote<F extends ChainFamily = ChainFamily> = WithFamilyDetails<
  { amount: string; fee: string; speed: FeeSpeed },
  'feeDetails',
  F
>

/** A transfer to review: `amount` in the asset's base units; no `assetId` is the chain's coin. */
export type InspectTransferInput = {
  amount: string
  assetId?: AssetId
  recipientAddress: string
  sendAll?: boolean
}

/** A transfer to send: at the reviewed `fee` (its quote), or at the default speed without one. */
export type PricedTransferInput<F extends ChainFamily = ChainFamily> = InspectTransferInput & {
  fee?: TransferFee<F>
}

export type SendTransferInput = PricedTransferInput & {
  /**
   * One per transfer the user confirms: a repeat with a key in flight or already sent resolves to
   * that send instead of paying again.
   */
  idempotencyKey: string
}

/** A recipient as a transfer reads it: `address` is its normalized form. */
export type TransferRecipient<F extends ChainFamily = ChainFamily> = WithFamilyDetails<
  { address: string },
  'recipientDetails',
  F
>

/**
 * A pasted or scanned payment request (an address, or a BIP21-style URI): `amount` in the base
 * units of `assetId` (the chain's coin when absent).
 */
export type PaymentRequest<F extends ChainFamily = ChainFamily> = WithFamilyDetails<
  {
    address: string
    amount?: string
    assetId?: AssetId
    label?: string
    lightning?: string
    message?: string
  },
  'recipientDetails',
  F
>

export type PaymentRequestResult<F extends ChainFamily = ChainFamily> =
  | { status: 'valid'; request: PaymentRequest<F> }
  | { status: 'invalid' }
  | { status: 'wrong-network' }

export type EstimateMaxSendInput = {
  assetId?: AssetId
  recipientAddress: string
}

/** `fee` in the base units of the chain's fee asset. */
export type EstimateMaxSendResult = {
  fee: string
  maxAmount: string
}

export type TransferReview<F extends ChainFamily = ChainFamily> = {
  amount: string
  assetId: AssetId
  quotes: TransferQuote<F>[]
  recipient: TransferRecipient<F>
}

/** A transfer signed and finalized, ready to broadcast as is. */
export type SignedTransfer = {
  hex: string
  txid: string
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

/** An asset the account holds on the chain: `amount` in base units. */
export type PortfolioAsset<F extends ChainFamily = ChainFamily> = WithFamilyDetails<
  {
    amount: string
    assetId: AssetId
    decimals: number
    isNative: boolean
    name: string
    symbol: string
  },
  'assetDetails',
  F
>

export type PortfolioData<F extends ChainFamily = ChainFamily> = {
  assets: PortfolioAsset<F>[]
}

export type PortfolioSnapshot<F extends ChainFamily = ChainFamily> = {
  data: PortfolioData<F> | null
  error: string | null
  isSyncing: boolean
  syncedAt: number | null
}

export type ActivityEntry = {
  /** What the transaction added to or took from this account, per asset. */
  changes: AssetChange[]
  /** In the base units of the chain's fee asset. */
  fee: string
  label?: TransactionNote
  timestamp: number | null
  txid: string
}

export type ActivityPage = {
  items: ActivityEntry[]
  /** The wallet was scanned since its load: until then, no items does not mean no transactions. */
  isScanned: boolean
  nextCursor: string | null
}

/** `assetId`: the transactions that changed this asset only; null for every transaction. */
export type GetActivityInput = {
  assetId: AssetId | null
  cursor: string | null
}
