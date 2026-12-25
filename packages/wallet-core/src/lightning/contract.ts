import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainId } from '../chains/ChainRecord'
import type { AssetId } from '../wallet/types'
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
  | { state: 'asleep'; custody: LightningCustody }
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
 * `moving` = our side of opening or closing channels until the node has it on chain, `onNode` =
 * on-chain on the node (not being spent, confirmed or not), a top-up an operation sent and the
 * node does not list yet included, `onNodeConfirmed` = the confirmed part of `onNode` (what can
 * be sent now; light-app's on-chain amount). The three never count the same money twice.
 * `feeBalance`: the native funds paying the asset wallet's on-chain fees.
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
   * An opening or closing of a channel, in place of its transactions on both sides; pending until
   * it is done.
   */
  | { kind: 'operation'; at: number; operation: LightningOperation }

/**
 * `lightning.activity` merges every wallet transaction with the Lightning items. `assetId`: the
 * wallet entries of this asset only (null or absent: every asset); the Lightning items are every
 * asset's either way.
 */
export type LightningActivityOptions = {
  assetId?: AssetId | null
}

/** Everything that can move of the asset, instead of an amount. */
export type AllFunds = { all: true }

/**
 * A move between the wallet and the node: amounts in msat, whole base units only. From the
 * wallet, `AllFunds` is its send-all, native asset only (the fee comes out of the amount).
 */
export type NodeMoveInput = { assetId: AssetId; amount: Msat | AllFunds }

/**
 * What a withdrawal can take. `available`: the node's confirmed on-chain funds of the asset.
 * `reserve`: native asset, while the node has channels: what the node keeps back for emergencies,
 * so `all` sends less than `available`; null otherwise or unknown. `free`: what the owner can
 * move, confirmed or on its way to confirming, after the reserve and the fee. `fee`: the network
 * fees about, in the native asset; null when unknown. `feeBalance`: issued assets only, the funds
 * paying that fee; when they are short, the withdrawal tops them up first (`feeBalanceTopUp`).
 */
export type WithdrawReview = {
  assetId: AssetId
  available: Msat
  free: Msat
  fee: Msat | null
  reserve: Msat | null
  feeBalance: Msat | null
  feeBalanceTopUp: FeeBalanceSource | null
}

/** A top-up of the fee balance an operation makes first, and where its money comes from. */
export type FeeBalanceSource = { amount: Msat; from: 'node' | 'wallet' }

/** A send from the node to any address; the same rules as a withdrawal. */
export type NodeSendInput = NodeMoveInput & {
  address: string
  /** Native asset only. */
  feeRate?: NodeFeeRate
  idempotencyKey: string
}

/**
 * - `top-up`: wallet → node.
 * - `fee-balance`: native funds to the node's fee balance, which pays issued assets' node fees.
 * - `open`: node → a new channel.
 * - `close`: a channel → node.
 * - `withdraw`: node → wallet.
 */
export type LightningOperationStepKind = 'top-up' | 'fee-balance' | 'open' | 'close' | 'withdraw'

/** A transaction of an operation. */
export type LightningOperationStep = {
  kind: LightningOperationStepKind
  assetId: AssetId
  /** Null until known: what a closing channel brings back. */
  amount: Msat | null
  /** The network fee about, in the native asset; null when it could not be estimated. */
  fee: Msat | null
  /** Where the money of a `fee-balance` step comes from; null for the others. */
  from: 'node' | 'wallet' | null
  /** `sent`: with the network, not yet confirmed (`open`: until the channel is usable). */
  status: 'waiting' | 'sent' | 'done' | 'failed'
  txid: string | null
}

export type LightningOperationKind =
  | 'open-channel'
  | 'close-channel'
  | 'top-up'
  | 'withdraw'
  | 'fee-balance'

/**
 * A move of money the core carries through its steps, across restarts. `stopped`: a step failed
 * (`stopCode`) and the owner decides: `retry`, or `returnToWallet` for a channel that did not
 * open. A `done` open with a failed step gave its money back to the wallet.
 */
export type LightningOperation = {
  id: string
  kind: LightningOperationKind
  assetId: AssetId
  /** What the owner moves: into the channel, out of it, or between the wallet and the node. */
  amount: Msat
  /** The channel opened or closed; null before it exists and for the other kinds. */
  channelId: string | null
  steps: LightningOperationStep[]
  status: 'running' | 'stopped' | 'done'
  stopCode: LightningErrorCode | null
  createdAt: number
  updatedAt: number
}

/** `operationId`: one per move the owner submits; a repeat returns that operation. */
export type OpenChannelInput = { operationId: string; assetId: AssetId; amount: Msat }
export type CloseChannelInput = { operationId: string; channelId: string; toWallet: boolean }
export type MoveOperationInput = NodeMoveInput & { operationId: string }
export type FeeBalanceTopUpInput = { operationId: string; amount: Msat }

/**
 * How a channel of `amount` would open now. `free`: what the node can open one with. The money
 * comes from the node first (`fromNode`), the rest from the wallet (`fromWallet`), which also
 * brings the native `reserve` the node must keep once it has a channel and the opening's fee.
 * `feeBalance`: issued assets, the top-up the opening needs; null when none. `canSend` and
 * `canReceive`: about what the new channel pays and is paid.
 */
export type OpenChannelPlan = {
  assetId: AssetId
  amount: Msat
  free: Msat
  fromNode: Msat
  fromWallet: Msat
  /** The part of `fromWallet` that stays on the node as its reserve. */
  reserve: Msat
  feeBalance: FeeBalanceSource | null
  steps: Pick<LightningOperationStep, 'kind' | 'assetId' | 'amount' | 'fee' | 'from'>[]
  /** Every step's fee, in the native asset; null when one could not be estimated. */
  fee: Msat | null
  canSend: Msat
  canReceive: Msat
}

/**
 * What closing a channel costs, about, in the native asset: the close itself, and the second step
 * that moves its money to the wallet, with the fee balance an issued asset needs for it.
 */
export type CloseChannelReview = {
  fee: Msat | null
  withdrawFee: Msat | null
  feeBalanceTopUp: FeeBalanceSource | null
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
 * the asset wallet's. `inputs` / `outputs`: the Lightning wallet's own. `at`: Unix ms, worked out
 * from the transaction's depth when the asset wallet does not date it.
 */
export type LightningNodeHistoryEntry = {
  transaction: LightningNodeTransaction
  at: number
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
  outputs: {
    providerAssetId: string
    amount: Msat
    confirmed: boolean
    reserved: boolean
    txid: string
  }[]
  /** Native funds paying the asset wallet's on-chain fees. */
  feeBalance: Msat
}

export type ProviderChannel = Omit<LightningChannel, 'assetId' | 'peerAlias'> & {
  providerAssetId: string
  /** The funding transaction's output the channel is; the closing transaction spends it. */
  fundingOutput: number | null
  /** Closed cooperatively: the node already lists its money on chain, confirmed or not. */
  isSettled: boolean
}

/**
 * Network fees about, in msat of the native asset. `send` is a native send of one input,
 * `perInput` each more. `openIssued` and `sendIssued`: what an issued asset's opening and send
 * take from the fee balance.
 */
export type NodeOnchainFees = {
  open: Msat
  openIssued: Msat
  close: Msat
  send: Msat
  sendIssued: Msat
  perInput: Msat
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
  /** What the node's on-chain transactions cost at its present rates; null when it has no rate. */
  onchainFees(): Promise<NodeOnchainFees | null>
  /** About what a new channel of `amount` pays and is paid, after what it keeps for itself. */
  estimateChannel(input: { providerAssetId: string; amount: Msat }): {
    canSend: Msat
    canReceive: Msat
  }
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
   * (native asset) or the asset wallet (issued assets).
   */
  openChannel(input: {
    peerId: string
    providerAssetId: string
    amount: Msat
    announce: boolean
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
