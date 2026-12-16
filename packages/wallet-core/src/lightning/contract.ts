import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainId } from '../chains/ChainRecord'
import type { AssetId, TransferFee } from '../wallet/types'
import type { LightningErrorCode } from './errors'

// Public DTOs (`WalletCore.lightning`)

/** Millisatoshis as a decimal string (u64). */
export type Msat = string

/** One account's Lightning on one chain; every Lightning operation names it. */
export type LightningScope = { accountGroupId: AccountGroupId; chainId: ChainId }

export type LightningAvailability =
  | { available: true; isTestNetwork: boolean }
  | { available: false; reason: 'no-service-for-chain' }

export type LightningCustody = 'service' | 'self'

export type Readiness = 'needs-funds' | 'funds-arriving' | 'opening-channel' | 'ready' | 'closing'

export type AssetReadiness = {
  assetId: AssetId
  canSend: Msat
  canReceive: Msat
  readiness: Readiness
}

/** `node-deleting`: the provider is deleting the node (deleted from another phone, for instance). */
export type LightningFailure =
  | 'node-failed'
  | 'node-deleting'
  | 'wrong-network'
  | 'unreachable'
  | 'credentials'

/**
 * Times are Unix milliseconds. `on` carries no readiness (`null`, no assets) when read passively:
 * readiness needs the node's channels and funds, which a passive read never asks for.
 */
export type LightningStatus =
  | { state: 'off' }
  /** Passive only: the stored phase says the node is stopped. */
  | { state: 'asleep' }
  | { state: 'connecting' }
  /** The node is starting and was never seen running from this phone. */
  | { state: 'starting'; since: number }
  /** The node is starting and was seen running before: it is waking up. */
  | { state: 'waking'; since: number }
  | { state: 'failed'; code: LightningFailure }
  | {
      state: 'on'
      custody: LightningCustody
      readiness: Readiness | null
      assets: AssetReadiness[]
    }

export type LightningAsset = {
  assetId: AssetId
  /** The provider's name for the asset; opaque to the core. */
  providerAssetId: string
  symbol: string
  name: string
  precision: number
  isNative: boolean
  price: { fromAssetId: AssetId; ratePpm: string; feeBase: Msat } | null
}

/**
 * Per asset the provider supports or the node holds: `inChannels` = our side of normal channels,
 * `moving` = our side of opening or closing channels, `onNode` = on-chain on the node (unspent,
 * confirmed or not), `onNodeConfirmed` = the part of `onNode` confirmed and not being spent (what
 * a withdrawal can take; light-app's on-chain amount). `feeBalance`: the native funds paying the
 * asset wallet's on-chain fees.
 */
export type LightningBalances = {
  assets: {
    assetId: AssetId
    inChannels: Msat
    moving: Msat
    onNode: Msat
    onNodeConfirmed: Msat
    canSend: Msat
    canReceive: Msat
  }[]
  feeBalance: Msat
}

export type LightningChannelState = 'opening' | 'normal' | 'closing' | 'closed'

/** How fast an on-chain send from the node should confirm. */
export type NodeFeeRate = 'slow' | 'normal' | 'urgent'

export type ChannelSide = 'local' | 'remote'

export type PaymentInputInvalidReason =
  | 'bad-json'
  | 'bad-version'
  | 'bad-fields'
  | 'bad-invoice'
  | 'hash-mismatch'
  | 'amount-mismatch'
  | 'not-whole-units'
  | 'unrecognized'

/** What a pasted or scanned Send input is. */
export type PaymentInput =
  | { kind: 'address'; address: string }
  | {
      kind: 'bolt11'
      request: string
      amount: Msat | null
      description: string | null
      payee: string
      expiresAt: number | null
      paymentHash: string
    }
  /**
   * A BOLT12 offer or BOLT12 invoice, paid in the native asset. No payment hash: paying an offer
   * fetches its invoice first.
   */
  | {
      kind: 'bolt12'
      what: 'offer' | 'invoice'
      request: string
      amount: Msat | null
      description: string | null
      issuer: string | null
    }
  | {
      kind: 'asset-invoice'
      wrapped: string
      bolt11: string
      assetId: AssetId
      amount: Msat
      paymentHash: string
    }
  | { kind: 'invalid'; reason: PaymentInputInvalidReason }
  | { kind: 'wrong-network' }
  /** `invoice-request`: a BOLT12 invoice request, which a payer sends and nobody pays. */
  | { kind: 'unsupported'; what: 'invoice-request' | 'lnurl' }

export type PayableRequest = Extract<PaymentInput, { kind: 'bolt11' | 'bolt12' | 'asset-invoice' }>

export type PayOptions = {
  maxFee?: Msat
  retryForSecs?: number
  maxDelay?: number
  partial?: Msat
  layers?: string[]
}

/**
 * `fromAssetId`: the asset to pay with. `null` = Automatic: an asset invoice is paid directly in
 * its asset, with a swap as the fallback; a BOLT11 or BOLT12 is paid in the native asset. Another
 * asset than the request's pays through a swap (a BOLT11 then needs a fixed amount; a BOLT12 pays
 * in the native asset only).
 */
export type PayInput = {
  request: PayableRequest
  fromAssetId: AssetId | null
  /** Asset payments only: the swap pricing tier (`PaymentQuote.tiers`); absent = the provider's default. */
  tier?: string
  /** BOLT11 or BOLT12 paid in the native asset, amountless only. */
  amount?: Msat
  /** BOLT11 or BOLT12 paid in the native asset only. */
  options?: PayOptions
  idempotencyKey: string
}

export type QuotePaymentInput = {
  request: PayableRequest
  /** Absent or the request's own asset: the provider's first price pair for the request's asset. */
  fromAssetId?: AssetId | null
}

/**
 * An estimate of paying a request with another asset, from the provider's price pairs. `ratePpm`:
 * msat of `fromAssetId` per 1,000,000 msat of the request's asset, plus `feeBase` per swap. Per
 * tier, `fromAmount` is what the payment costs in `fromAssetId`, routing fees aside.
 */
export type PaymentQuote = {
  fromAssetId: AssetId
  ratePpm: string
  feeBase: Msat
  tiers: { name: string; ratePpm: string; fromAmount: Msat }[]
}

export type PaymentResult =
  | { status: 'complete'; paymentHash: string; preimage: string; fee: Msat | null }
  | { status: 'pending'; paymentHash: string }
  | { status: 'failed'; paymentHash: string; code: LightningErrorCode }

export type LightningPaymentStatus = 'pending' | 'complete' | 'failed'

export type LightningPaymentDetail = {
  paymentHash: string
  status: LightningPaymentStatus
  assetId: AssetId
  /** Null when the node does not report it (fee then null too). */
  amount: Msat | null
  sent: Msat | null
  fee: Msat | null
  preimage: string | null
  destination: string | null
  parts: number | null
  createdAt: number
  completedAt: number | null
  description: string | null
  bolt11: string | null
  /** The BOLT12 invoice paid, for a payment of an offer or a BOLT12 invoice. */
  bolt12: string | null
  /**
   * This phone's pay call for it is still running (light-app's "Routing…"). False once the call
   * answered, while the node may still report it `pending` (in flight), and for a payment started
   * elsewhere.
   */
  routing: boolean
}

export type InvoiceOptions = {
  expirySecs?: number
  label?: string
  cltv?: number
  fallback?: string
  preimage?: string
  exposePrivateChannels?: boolean | string[]
}

export type CreateInvoiceInput = {
  assetId: AssetId
  /** Required for an issued asset. */
  amount: Msat | null
  description: string
  /** Native asset only. */
  options?: InvoiceOptions
}

export type LightningInvoiceStatus = 'unpaid' | 'paid' | 'expired'

export type LightningInvoice = {
  paymentHash: string
  assetId: AssetId
  amount: Msat | null
  description: string | null
  label: string
  /** The BOLT11 or BOLT12 invoice as is, or the wrapped asset invoice. */
  shareText: string
  /** The BOLT11 or BOLT12 invoice uppercased (denser QR), or the wrapped asset invoice as is. */
  qrText: string
  status: LightningInvoiceStatus
  createdAt: number | null
  paidAt: number | null
  received: Msat | null
  expiresAt: number | null
  preimage: string | null
}

/**
 * A BOLT12 payment this phone started that the node does not list yet (light-app's live payment
 * row): `routing` while its pay call runs, `unknown` once the call failed with an unknown outcome
 * (until the node lists it final or `clearUnresolvedPayment` clears it). Native asset. `amount`:
 * the request's or the one entered. `description`: the offer's.
 */
export type LightningBolt12Payment = {
  request: string
  status: 'routing' | 'unknown'
  assetId: AssetId
  amount: Msat | null
  description: string | null
  createdAt: number
}

/**
 * A node on-chain transaction as light-app's Home lists it (`MainTab.kt:160-176`): one asset and
 * its signed msat `amount` — the issued asset the asset wallet moved, else the Lightning wallet's
 * net (its outputs less its inputs, fee included), else the asset wallet's native net.
 * `fee-top-up`: native funds from the Lightning wallet to the asset wallet's fee balance
 * (light-app's "Fee balance top-up"); `amount` is what reached it.
 */
export type LightningNodeActivity = {
  transaction: LightningNodeTransaction
  kind: 'move' | 'fee-top-up'
  assetId: AssetId
  amount: string
}

/**
 * `at`: Unix ms. A node transaction's is the asset wallet's time, else estimated from its block
 * depth when first read (as light-app does) and kept from then on; an unconfirmed one counts as
 * pending.
 */
export type LightningActivityItem =
  | { kind: 'payment'; at: number; detail: LightningPaymentDetail }
  | { kind: 'bolt12-payment'; at: number; payment: LightningBolt12Payment }
  /** Paid invoices only. */
  | { kind: 'invoice'; at: number; invoice: LightningInvoice }
  /**
   * Node on-chain transactions of both wallets the account's wallet does not also hold; one that
   * moved nothing in any asset is left out, as in light-app.
   */
  | { kind: 'node-transaction'; at: number; activity: LightningNodeActivity }

/**
 * `lightning.activity` merges every wallet transaction with the Lightning items. `assetId`: the
 * wallet entries of this asset only (null or absent: every asset); the Lightning items are every
 * asset's either way.
 */
export type LightningActivityOptions = {
  assetId?: AssetId | null
}

/**
 * Moves between the wallet and the node: amounts in msat, whole base units only. `AllFunds`: the
 * wallet's send-all, native asset only (the fee comes out of the amount).
 */
export type TopUpInput = {
  assetId: AssetId
  amount: Msat | AllFunds
  /** One of the review's quotes; absent = the wallet's default speed. */
  fee?: TransferFee
  idempotencyKey: string
}

/** Everything the node can send of the asset, instead of an amount. */
export type AllFunds = { all: true }

export type InspectWithdrawInput = { assetId: AssetId; amount: Msat | AllFunds }

export type WithdrawInput = InspectWithdrawInput & {
  /** Native asset only. */
  feeRate?: NodeFeeRate
  idempotencyKey: string
}

/**
 * What a withdrawal can take. `available`: the node's confirmed on-chain funds of the asset.
 * `reserve`: native asset, while the node has channels: what the node keeps back for emergencies,
 * so `all` sends less than `available`; null otherwise or unknown. `feeBalance`: issued assets
 * only, the funds paying the send's fee; a withdrawal needs it above zero.
 */
export type WithdrawReview = {
  assetId: AssetId
  available: Msat
  reserve: Msat | null
  feeBalance: Msat | null
}

/** A send from the node to any address; the same rules as a withdrawal. */
export type NodeSendInput = WithdrawInput & { address: string }

/** Always with the provider's swap service, dual-funded. */
export type OpenChannelInput = {
  assetId: AssetId
  amount: Msat
  announce: boolean
  /** Native asset only. */
  minConf?: number
  /** Native asset only. */
  feeRate?: NodeFeeRate
  idempotencyKey: string
}

export type LightningChannel = {
  id: string
  peerId: string
  peerAlias: string | null
  peerConnected: boolean
  assetId: AssetId
  state: LightningChannelState
  /** The provider's own state name, for details. */
  providerState: string
  ours: Msat
  total: Msat | null
  spendable: Msat
  receivable: Msat
  shortChannelId: string | null
  fundingTxid: string | null
  opener: ChannelSide
  isPrivate: boolean | null
  /** What we must keep in the channel; null when the node does not report it. */
  ourReserve: Msat | null
  /** Our routing fee for payments forwarded through the channel: base, and parts per million. */
  feeBase: Msat | null
  feePpm: number | null
}

export type ChannelCloseCause = 'unknown' | 'local' | 'user' | 'remote' | 'protocol' | 'onchain'

export type LightningClosedChannel = {
  id: string
  peerId: string | null
  shortChannelId: string | null
  opener: ChannelSide
  closer: ChannelSide | null
  isPrivate: boolean
  fundingTxid: string
  total: Msat
  finalToUs: Msat
  cause: ChannelCloseCause
  lastCommitmentTxid: string | null
}

/** The node's channels with peers, and the channels it closed. */
export type LightningChannels = { open: LightningChannel[]; closed: LightningClosedChannel[] }

export type CloseChannelResult = {
  closeType: 'mutual' | 'unilateral' | 'unopened'
  txids: string[]
}

export type UtxoStatus = 'unconfirmed' | 'confirmed' | 'spent' | 'immature'

/** `wallet`: the node's Lightning wallet (native asset) or its asset wallet. */
export type LightningUtxo = {
  wallet: 'lightning' | 'assets'
  txid: string
  vout: number
  assetId: AssetId
  amount: Msat
  address: string | null
  status: UtxoStatus
  reserved: boolean
  blockHeight: number | null
  /** Asset wallet only. */
  confirmations: number | null
}

/**
 * One on-chain transaction of the node, from its Lightning wallet, its asset wallet, or both.
 * Unconfirmed: `blockHeight` null. `time`: Unix ms, asset wallet only. Signed amounts: what the
 * asset wallet gained (positive) or lost.
 */
export type LightningNodeTransaction = {
  txid: string
  blockHeight: number | null
  time: number | null
  lightning: {
    inputs: { txid: string; index: number }[]
    outputs: { index: number; amount: Msat; isFee: boolean }[]
  } | null
  assets: {
    amounts: { assetId: AssetId; amount: string }[]
    fee: Msat
    outputs: { assetId: AssetId; amount: string; address: string }[]
  } | null
}

/** One amount of a node transaction: signed msat; `transfer`: moved between the node's own wallets. */
export type NodeTransactionLine = { assetId: AssetId; amount: string; transfer: boolean }

/** An input or output of the Lightning wallet the node tracks, with the output it is. */
export type TrackedIo = { index: number; utxo: LightningUtxo }

/**
 * A node transaction and what it did, by light-app's rules (`TransactionsTab.kt:200-260`).
 * `kind`: `move` (the lines are net amounts), `fee-top-up` (native funds from the Lightning wallet
 * to the asset wallet's fee balance: light-app's "Fee balance top-up"), `regroup` (nothing net:
 * the lines show what moved). `fee`: the Lightning wallet's when it funded the transaction, plus
 * the asset wallet's. `inputs` / `outputs`: the Lightning wallet's own.
 */
export type LightningNodeHistoryEntry = {
  transaction: LightningNodeTransaction
  kind: 'move' | 'fee-top-up' | 'regroup'
  lines: NodeTransactionLine[]
  fee: Msat
  inputs: TrackedIo[]
  outputs: TrackedIo[]
}

/** A dry run of routing a payment. `source` null: this node. */
export type RouteCheckInput = {
  source: string | null
  destination: string
  amount: Msat
  maxFee: Msat
  finalCltv: number
  maxDelay: number | null
  layers: string[]
}

export type RouteCheck = {
  probabilityPpm: number
  routes: {
    probabilityPpm: number
    amount: Msat
    finalCltv: number
    path: {
      shortChannelIdDir: string
      nodeId: string | null
      amount: Msat | null
      delay: number | null
    }[]
  }[]
}

/** `assetChannelMinimum`: the least fee balance an issued-asset channel opens with. */
export type LightningFeeBalance = { balance: Msat; assetChannelMinimum: Msat }

export type FeeBalanceTopUpInput = { amount: Msat; feeRate?: NodeFeeRate; idempotencyKey: string }

/** Times are Unix ms; `nextClaimAt` null = a claim is possible now. */
export type LightningFaucet = {
  enabled: boolean
  amount: Msat
  /** What the faucet holds; null when unknown. */
  balance: Msat | null
  intervalSecs: number
  nextClaimAt: number | null
  unlimited: boolean
}

export type FaucetClaim = {
  txid: string
  amount: Msat
  address: string
  nextClaimAt: number | null
}

/** A refused claim carries the faucet as read again after the refusal. */
export type FaucetClaimResult =
  | { status: 'claimed'; claim: FaucetClaim }
  | { status: 'refused'; code: LightningErrorCode; faucet: LightningFaucet }

export type OnChainMoveResult = { txid: string }

// Provider-side data

/** How the node secret comes from the wallet's phrase. */
export type NodeDerivation = { scheme: 'bip85'; index: number; words: 12 | 24 }

/**
 * The service-held node's secret of account N: `bip85(walletPhrase, 24 words, N)`, path
 * `m/83696968'/39'/0'/24'/N'`.
 */
export function serviceNodeDerivation(accountIndex: number): NodeDerivation {
  return { index: accountIndex, scheme: 'bip85', words: 24 }
}

/** An account's secret: its wallet's phrase and its index in that wallet. */
export type AccountSecret = { accountIndex: number; walletMnemonic: string }

/** Hands the account's secret to `run` and forgets it; the core owns the wallet's phrase. */
export type AccountSecretAccess = <T>(run: (secret: AccountSecret) => Promise<T>) => Promise<T>

export type ProviderPhase = 'starting' | 'running' | 'stopped' | 'failed' | 'deleting' | 'unknown'

export type ProviderAsset = {
  providerAssetId: string
  symbol: string
  name: string
  precision: number
  isNative: boolean
  price: { fromProviderAssetId: string; ratePpm: string; feeBase: Msat } | null
}

export type NodeFunds = {
  /**
   * Unspent on-chain outputs the node holds, per asset: the Lightning wallet's (native asset) and
   * the asset wallet's issued assets. The asset wallet's native funds are `feeBalance`, not here.
   * `reserved`: being spent by a transaction not yet confirmed.
   */
  outputs: { providerAssetId: string; amount: Msat; confirmed: boolean; reserved: boolean }[]
  /** Native funds paying the asset wallet's on-chain fees. */
  feeBalance: Msat
}

export type ProviderChannel = Omit<LightningChannel, 'assetId' | 'peerAlias'> & {
  providerAssetId: string
}

export type ProviderClosedChannel = LightningClosedChannel

export type LightningNodeInfo = {
  /** The Lightning node id (public key). */
  id: string
  alias: string | null
  color: string
  /** The network the node runs, in the provider's terms. */
  network: string
  blockHeight: number
  version: string
  peers: number
  activeChannels: number
  inactiveChannels: number
  pendingChannels: number
  feesCollected: Msat
  /** The addresses the node announces, as `host:port`. */
  addresses: string[]
  /** What a peer connects with: `id@host:port` of the first address, else the id alone. */
  connectString: string
}

export type ProviderUtxo = Omit<LightningUtxo, 'assetId'> & { providerAssetId: string }

/** A transaction of the node's Lightning wallet. Unconfirmed: `blockHeight` null. */
export type ProviderNodeTransaction = {
  txid: string
  blockHeight: number | null
  inputs: { txid: string; index: number }[]
  outputs: { index: number; amount: Msat; isFee: boolean }[]
}

/** A transaction of the node's asset wallet; amounts signed msat, per asset once. */
export type ProviderAssetTransaction = {
  txid: string
  blockHeight: number | null
  /** Unix ms. */
  time: number | null
  amounts: { providerAssetId: string; amount: string }[]
  fee: Msat
  outputs: { providerAssetId: string; amount: string; address: string }[]
}

export type ProviderQuote = Omit<PaymentQuote, 'fromAssetId'> & { fromProviderAssetId: string }

/**
 * What an asset payment or a swap quote is for: an asset invoice as the payer scanned it, or a
 * fixed-amount BOLT11 in the native asset, which the provider wraps as an asset invoice.
 */
export type ProviderAssetPayable =
  | { kind: 'asset-invoice'; wrapped: string }
  | { kind: 'bolt11'; request: string; paymentHash: string; amount: Msat }

/** The node every channel is opened with. `address`: `host:port`. */
export type SwapService = { nodeId: string; address: string }

export type DecodedBolt11 = {
  kind: 'bolt11'
  paymentHash: string
  amount: Msat | null
  description: string | null
  payee: string
  expiresAt: number | null
}

/** A BOLT12 offer or invoice: the offer's description and issuer, its amount if fixed. */
export type DecodedBolt12 = {
  kind: 'bolt12'
  what: 'offer' | 'invoice'
  amount: Msat | null
  description: string | null
  issuer: string | null
}

export type DecodedRequest = DecodedBolt11 | DecodedBolt12

/** An invoice the node issued: a BOLT11, or a BOLT12 invoice answering an offer. */
export type ProviderInvoice = {
  paymentHash: string
  providerAssetId: string
  amount: Msat | null
  description: string | null
  label: string
  /** Set for an asset invoice: what the payer scans. */
  wrapped: string | null
  status: LightningInvoiceStatus
  createdAt: number | null
  paidAt: number | null
  received: Msat | null
  expiresAt: number | null
  preimage: string | null
} & ({ bolt11: string; bolt12: null } | { bolt11: null; bolt12: string })

export type ProviderPayment = Omit<LightningPaymentDetail, 'assetId' | 'routing'> & {
  providerAssetId: string
}

export type ProviderCreateInvoiceInput = {
  providerAssetId: string
  amount: Msat | null
  description: string
  label: string
  options?: Omit<InvoiceOptions, 'label'>
}

/**
 * `bolt11`, `bolt12` (offer or invoice): paid in the native asset (xpay). `asset`: paid through the
 * provider's asset payments, `fromProviderAssetId` null = direct in the payable's asset with a swap
 * as the fallback.
 */
export type ProviderPayInput =
  | { kind: 'bolt11'; request: string; amount?: Msat; options?: PayOptions }
  | { kind: 'bolt12'; request: string; amount?: Msat; options?: PayOptions }
  | {
      kind: 'asset'
      payable: ProviderAssetPayable
      fromProviderAssetId: string | null
      tier?: string
    }

/**
 * How the provider names a chain's native asset (the chain's adapter says). `matches`: whether an
 * id the provider reports names it; some provider builds report it by another id than `id`.
 */
export type ProviderNativeAsset = { id: string; matches: (providerAssetId: string) => boolean }

/**
 * An asset invoice: a BOLT11 for the payment hash, wrapped with the asset (a provider asset id) and
 * the amount BOLT11 cannot carry. `amountMsat` is exact.
 */
export type ProviderAssetInvoice = {
  bolt11: string
  paymentHash: string
  asset: string
  amountMsat: Msat
}

// Ports

/**
 * The provider's client, one for every chain family: owns its transport, authentication and
 * stored credentials, and knows which chains (CAIP-2 ids) it serves.
 */
export interface LightningProviderClient {
  readonly provider: string
  readonly custody: LightningCustody
  /** Whether the provider runs nodes for the chain. */
  serves(chainId: ChainId): boolean
  /**
   * Finds the scope's node, or registers one only when the provider has none. `derivation`: how
   * the node's secret came from the account's secret.
   */
  attach(
    scope: LightningScope,
  ): Promise<{ providerNodeId: string; created: boolean; derivation: NodeDerivation }>
  /** For a node the provider reports as failed: delete it and register a new one, same key. */
  recreate(scope: LightningScope): Promise<{ providerNodeId: string }>
  /**
   * A live node naming the chain's native asset `native`; rejects with `not-enabled` when the scope
   * was never attached.
   */
  connect(scope: LightningScope, native: ProviderNativeAsset): Promise<LightningNode>
  /** Passive: the stored phase; never wakes the node. */
  summary(scope: LightningScope): Promise<{ phase: ProviderPhase }>
  /** Drops what the client stored for the account's nodes. */
  forgetAccount(accountGroupId: AccountGroupId): Promise<void>
  /**
   * Reads a pasted asset invoice in the provider's format, its native asset named `native.id`.
   * `null` when the text is no asset invoice at all; otherwise the invoice or why it is not valid.
   * The BOLT11 inside is not checked here.
   */
  readAssetInvoice(
    text: string,
    native: ProviderNativeAsset,
  ): { invoice: ProviderAssetInvoice } | { invalid: PaymentInputInvalidReason } | null
}

/** A live connection to one node. Rejects with a `LightningError` whose code the core reads. */
export interface LightningNode {
  /** Active: wakes a stopped node, which then reports `starting`. */
  phase(): Promise<Exclude<ProviderPhase, 'stopped'>>
  info(): Promise<LightningNodeInfo>
  assets(): Promise<ProviderAsset[]>
  funds(): Promise<NodeFunds>
  channels(): Promise<ProviderChannel[]>
  /** The node creates BOLT11 invoices only. */
  createInvoice(
    input: ProviderCreateInvoiceInput,
  ): Promise<Extract<ProviderInvoice, { bolt12: null }>>
  invoices(input?: { paymentHash?: string }): Promise<ProviderInvoice[]>
  /** Rejects with `invalid-request` when `request` is no valid BOLT11, BOLT12 offer or invoice. */
  decode(request: string): Promise<DecodedRequest>
  pay(input: ProviderPayInput): Promise<PaymentResult>
  payments(input?: { paymentHash?: string }): Promise<ProviderPayment[]>
  /** Rejects with the provider's code when no price pair can pay the payable's asset. */
  quote(input: {
    payable: ProviderAssetPayable
    fromProviderAssetId: string | null
  }): Promise<ProviderQuote>
  /** What the node keeps on chain for emergencies while it has channels; null when not set. */
  emergencyReserve(): Promise<Msat | null>
  /** A fresh address of the Lightning wallet (native asset). */
  newAddress(): Promise<string>
  /** A fresh address of the asset wallet: issued assets, and native funds as fee balance. */
  newAssetAddress(): Promise<string>
  /** Sends native funds from the Lightning wallet; `amount` in whole sats (msat multiple of 1000). */
  withdraw(input: {
    address: string
    amount: Msat | AllFunds
    feeRate?: NodeFeeRate
  }): Promise<OnChainMoveResult>
  /** Sends an issued asset from the asset wallet; `amount` in whole base units (msat multiple of 1000). */
  sendAsset(input: {
    address: string
    providerAssetId: string
    amount: Msat
  }): Promise<OnChainMoveResult>
  utxos(): Promise<ProviderUtxo[]>
  transactions(): Promise<ProviderNodeTransaction[]>
  assetTransactions(): Promise<ProviderAssetTransaction[]>
  swapService(): Promise<SwapService | null>
  /** `address` (`host:port`) null: the address the node already knows. */
  connectPeer(input: { nodeId: string; address: string | null }): Promise<void>
  /**
   * Opens a dual-funded channel with the connected `peerId`, funded from the Lightning wallet
   * (native asset; `minConf`, `feeRate` apply) or the asset wallet (issued assets).
   */
  openChannel(input: {
    peerId: string
    providerAssetId: string
    amount: Msat
    announce: boolean
    minConf?: number
    feeRate?: NodeFeeRate
  }): Promise<{ txid: string; channelId: string }>
  closeChannel(channelId: string): Promise<CloseChannelResult>
  closedChannels(): Promise<ProviderClosedChannel[]>
  /** The node's static channel backups, one hex entry per channel. */
  staticBackup(): Promise<string[]>
  /** The node's emergency-recover file, hex. */
  emergencyRecoverData(): Promise<string>
  /** The node's gossip alias; null when unknown. */
  nodeAlias(nodeId: string): Promise<string | null>
  /** Signs `message` with the node key: the zbase32 signature (`signmessage`). */
  signMessage(message: string): Promise<string>
  /**
   * Checks a zbase32 `signature` of `message` (`checkmessage`): against `pubkey` (hex) when given,
   * else against the key it recovers, verified only when the node knows that node.
   */
  checkMessage(input: {
    message: string
    signature: string
    pubkey: string | null
  }): Promise<{ verified: boolean; pubkey: string }>
  routes(input: RouteCheckInput): Promise<RouteCheck>
  faucet(providerAssetId: string): Promise<LightningFaucet>
  claimFaucet(providerAssetId: string): Promise<FaucetClaim>
  close(): void
}

/** The wallet transaction label origin of moves between the wallet and the node. */
export const LIGHTNING_LABEL_ORIGIN = 'lightning'

/** The wallet transaction label action of a move between the wallet and the node. */
export type LightningWalletAction = 'top-up' | 'withdraw'
