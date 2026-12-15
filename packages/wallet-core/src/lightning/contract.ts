import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type {
  ActivityPage,
  InspectTransferInput,
  SendTransferInput,
  SendTransferResult,
  TransferFee,
  TransferReview,
} from '../accounts/types'
import type { ChainId, ChainRecord } from '../chains/ChainRecord'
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
  rawAssetId: string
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
  rawAssetId: string
  /** The provider's name for the asset; opaque to the core. */
  providerAssetId: string
  symbol: string
  name: string
  precision: number
  isNative: boolean
  price: { fromRawAssetId: string; ratePpm: string; feeBase: Msat } | null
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
    rawAssetId: string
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
      rawAssetId: string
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
 * `fromRawAssetId`: the asset to pay with. `null` = Automatic: an asset invoice is paid directly in
 * its asset, with a swap as the fallback; a BOLT11 or BOLT12 is paid in the native asset. Another
 * asset than the request's pays through a swap (a BOLT11 then needs a fixed amount; a BOLT12 pays
 * in the native asset only).
 */
export type PayInput = {
  request: PayableRequest
  fromRawAssetId: string | null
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
  fromRawAssetId?: string | null
}

/**
 * An estimate of paying a request with another asset, from the provider's price pairs. `ratePpm`:
 * msat of `fromRawAssetId` per 1,000,000 msat of the request's asset, plus `feeBase` per swap. Per
 * tier, `fromAmount` is what the payment costs in `fromRawAssetId`, routing fees aside.
 */
export type PaymentQuote = {
  fromRawAssetId: string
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
  rawAssetId: string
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
  swap: { fromRawAssetId: string; spent: Msat | null } | null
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
  rawAssetId: string
  /** Required for an issued asset. */
  amount: Msat | null
  description: string
  /** Native asset only. */
  options?: InvoiceOptions
}

export type LightningInvoiceStatus = 'unpaid' | 'paid' | 'expired'

export type LightningInvoice = {
  paymentHash: string
  rawAssetId: string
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

export type LightningActivityItem =
  | { kind: 'payment'; at: number; detail: LightningPaymentDetail }
  /** Paid invoices only. */
  | { kind: 'invoice'; at: number; invoice: LightningInvoice }

/**
 * Which wallet entries `lightning.activity` merges with the Lightning items. `walletEntries`:
 * `lightning` (default) only the wallet's top-ups and withdrawals; `all` every wallet transaction,
 * so the page is the account's whole activity on the chain. `rawAssetId`: the wallet entries of
 * this asset only (null or absent: every asset); the Lightning items are every asset's either way.
 */
export type LightningActivityOptions = {
  walletEntries?: 'all' | 'lightning'
  rawAssetId?: string | null
}

/**
 * Moves between the wallet and the node: amounts in msat, whole base units only. `AllFunds`: the
 * wallet's send-all, native asset only (the fee comes out of the amount).
 */
export type TopUpInput = {
  rawAssetId: string
  amount: Msat | AllFunds
  /** One of the review's quotes; absent = the wallet's default speed. */
  fee?: TransferFee
  idempotencyKey: string
}

/** Everything the node can send of the asset, instead of an amount. */
export type AllFunds = { all: true }

export type InspectWithdrawInput = { rawAssetId: string; amount: Msat | AllFunds }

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
  rawAssetId: string
  available: Msat
  reserve: Msat | null
  feeBalance: Msat | null
}

/** A send from the node to any address; the same rules as a withdrawal. */
export type NodeSendInput = WithdrawInput & { address: string }

/** Always with the provider's swap service, dual-funded. */
export type OpenChannelInput = {
  rawAssetId: string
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
  rawAssetId: string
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
  rawAssetId: string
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
    amounts: { rawAssetId: string; amount: string }[]
    fee: Msat
    outputs: { rawAssetId: string; amount: string; address: string }[]
  } | null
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

/** How the node secret comes from the account secret. */
export type NodeDerivation = { scheme: 'bip85'; index: number; words: 12 | 24 }

/**
 * The service-held node's secret: `bip85(account, 0, 24)`, path `m/83696968'/39'/0'/24'/0'`.
 * Account seeds are 12-word children (`…/12'/N'`), so a node secret never equals one.
 */
export const SERVICE_NODE_DERIVATION: NodeDerivation = { index: 0, scheme: 'bip85', words: 24 }

/** Hands the account's mnemonic to `run` and forgets it; the core owns the account secret. */
export type AccountSecretAccess = <T>(run: (accountMnemonic: string) => Promise<T>) => Promise<T>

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

export type ProviderChannel = Omit<LightningChannel, 'rawAssetId' | 'peerAlias'> & {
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

export type ProviderUtxo = Omit<LightningUtxo, 'rawAssetId'> & { providerAssetId: string }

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

export type ProviderQuote = Omit<PaymentQuote, 'fromRawAssetId'> & { fromProviderAssetId: string }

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

export type ProviderPayment = Omit<LightningPaymentDetail, 'rawAssetId' | 'swap' | 'routing'> & {
  providerAssetId: string
  swap: { fromProviderAssetId: string; spent: Msat | null } | null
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

// Ports

/** The provider's client: owns its transport, authentication and stored credentials. */
export interface LightningProviderClient {
  readonly provider: string
  readonly custody: LightningCustody
  /** How the client derives the node secret from the account secret. */
  readonly derivation: NodeDerivation
  /** Finds the scope's node, or registers one only when the provider has none. */
  attach(
    scope: LightningScope,
    chain: ChainRecord,
  ): Promise<{ providerNodeId: string; created: boolean }>
  /** For a node the provider reports as failed: delete it and register a new one, same key. */
  recreate(scope: LightningScope, chain: ChainRecord): Promise<{ providerNodeId: string }>
  /** A live node; rejects with `not-enabled` when the scope was never attached. */
  connect(scope: LightningScope, chain: ChainRecord): Promise<LightningNode>
  /** Passive: the stored phase; never wakes the node. */
  summary(scope: LightningScope, chain: ChainRecord): Promise<{ phase: ProviderPhase }>
  /** Drops what the client stored for the account's nodes. */
  forgetAccount(accountGroupId: AccountGroupId): Promise<void>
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
  /** The node's gossip alias; null when unknown. */
  nodeAlias(nodeId: string): Promise<string | null>
  routes(input: RouteCheckInput): Promise<RouteCheck>
  faucet(providerAssetId: string): Promise<LightningFaucet>
  claimFaucet(providerAssetId: string): Promise<FaucetClaim>
  close(): void
}

/** The network a chain's Lightning runs on. */
export type LightningNetwork = {
  /** The network the node must report (`LightningNodeInfo.network`). */
  expectedNetwork: string
  isTestNetwork: boolean
}

/** The wallet transaction label origin of moves between the wallet and the node. */
export const LIGHTNING_LABEL_ORIGIN = 'lightning'

/** The wallet transaction label action of a move between the wallet and the node. */
export type LightningWalletAction = 'top-up' | 'withdraw'

/**
 * The account's own wallet on the chain, for moves between it and the node. Amounts in the
 * wallet's base units. Every method works for the scope's account, selected or not.
 */
export type LightningWalletSide = {
  inspectSend: (
    scope: LightningScope,
    chain: ChainRecord,
    input: InspectTransferInput,
  ) => Promise<TransferReview>
  /**
   * Sends with the wallet's keyed-send rules, keys per scope: a key in flight or sent returns
   * that send.
   */
  send: (
    scope: LightningScope,
    chain: ChainRecord,
    input: SendTransferInput,
  ) => Promise<SendTransferResult>
  /** Whether `send` rejecting with `error` may have broadcast its transaction. */
  sendMayHaveBroadcast: (error: unknown) => boolean
  /** A fresh receive address of the scope's wallet, in the form the node can pay (unconfidential). */
  receiveAddress: (scope: LightningScope, chain: ChainRecord) => Promise<string>
  /** Labels a wallet transaction `{ origin: LIGHTNING_LABEL_ORIGIN, action }`. */
  label: (txid: string, action: LightningWalletAction) => Promise<void>
  /** A page of the scope's wallet activity with labels: `rawAssetId`'s, or every asset's (null). */
  activityPage: (
    scope: LightningScope,
    chain: ChainRecord,
    cursor: string | null,
    rawAssetId: string | null,
  ) => Promise<ActivityPage>
}

/** The chain's names for the provider's asset ids, both ways. */
export type LightningAssetIds = {
  /** The chain's native asset, which BOLT11 invoices are in. */
  nativeRawAssetId: string
  toRaw: (providerAssetId: string) => string
  toProvider: (rawAssetId: string) => string
}

/** What a chain group offering Lightning adds (`ChainGroup.lightning`). */
export type ChainGroupLightning = {
  /** Null when no provider serves the chain. */
  network: (chain: ChainRecord) => LightningNetwork | null
  client: LightningProviderClient
  assetIds: (chain: ChainRecord) => LightningAssetIds
  /**
   * `amount` in the chain's base units, what its wallet and on-chain sends take; rejects with
   * `invalid-request` when it is no whole number of them.
   */
  toBaseUnits: (amount: Msat) => string
  wallet: LightningWalletSide
  /**
   * Classifies Send input for the scope's account. Addresses need no node; a Lightning request is
   * decoded through `decode`, which rejects with `not-available` / `not-enabled` when the chain or
   * the account has no Lightning.
   */
  readPaymentInput: (
    scope: LightningScope,
    chain: ChainRecord,
    text: string,
    decode: (request: string) => Promise<DecodedRequest>,
  ) => Promise<PaymentInput>
}
