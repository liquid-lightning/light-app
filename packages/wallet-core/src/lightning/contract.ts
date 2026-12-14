import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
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
 * Per asset: `inChannels` = our side of normal channels, `moving` = our side of opening or closing
 * channels, `waiting` = on-chain on the node.
 */
export type LightningBalances = {
  assets: {
    rawAssetId: string
    inChannels: Msat
    moving: Msat
    waiting: Msat
    canSend: Msat
    canReceive: Msat
  }[]
  feeBalance: Msat
}

export type LightningChannelState = 'opening' | 'normal' | 'closing' | 'closed'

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
  | { kind: 'unsupported'; what: 'bolt12' | 'lnurl' }

export type PayableRequest = Extract<PaymentInput, { kind: 'bolt11' | 'asset-invoice' }>

export type PayOptions = {
  maxFee?: Msat
  retryForSecs?: number
  maxDelay?: number
  partial?: Msat
  layers?: string[]
}

/** A payment in the request's own asset: L-BTC for BOLT11, the invoice's asset for asset invoices. */
export type PayInput = {
  request: PayableRequest
  /** Amountless BOLT11 only. */
  amount?: Msat
  /** BOLT11 only. */
  options?: PayOptions
  idempotencyKey: string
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
  amount: Msat
  sent: Msat | null
  fee: Msat | null
  preimage: string | null
  destination: string | null
  parts: number | null
  createdAt: number
  completedAt: number | null
  description: string | null
  bolt11: string | null
  swap: { fromRawAssetId: string; spent: Msat | null } | null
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
  /** The BOLT11 as is, or the wrapped asset invoice. */
  shareText: string
  /** The BOLT11 uppercased (denser QR), or the wrapped asset invoice as is. */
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

// Provider-side data (opaque to the core where it says so)

/** One deployment of a provider for one chain; `id` fingerprints its config (URL + CA). */
export type ProviderEndpoint = {
  readonly provider: string
  readonly id: string
  readonly data: unknown
}

/** A device's credentials for one node; `data` is JSON-serialisable and only its adapter reads it. */
export type NodeCredentials = {
  readonly provider: string
  /** Unix milliseconds. */
  readonly expiresAt: number | null
  readonly data: unknown
}

/** How the node secret comes from the account secret. */
export type NodeDerivation = { scheme: 'bip85'; index: number; words: 12 | 24 }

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
  /** On-chain outputs the node holds, per asset. */
  outputs: { providerAssetId: string; amount: Msat; confirmed: boolean }[]
  /** Native funds paying the asset wallet's on-chain fees. */
  feeBalance: Msat
}

export type ProviderChannel = {
  id: string
  peerId: string
  providerAssetId: string
  state: LightningChannelState
  /** The provider's own state name, for details. */
  providerState: string
  ours: Msat
  spendable: Msat
  receivable: Msat
}

export type LightningNodeInfo = {
  /** The Lightning node id (public key). */
  id: string
  alias: string | null
  /** The network the node runs, in the provider's terms. */
  network: string
  blockHeight: number
  version: string
}

export type DecodedBolt11 = {
  paymentHash: string
  amount: Msat | null
  description: string | null
  payee: string
  expiresAt: number | null
}

export type ProviderInvoice = {
  paymentHash: string
  providerAssetId: string
  amount: Msat | null
  description: string | null
  label: string
  bolt11: string
  /** Set for an asset invoice: what the payer scans. */
  wrapped: string | null
  status: LightningInvoiceStatus
  createdAt: number | null
  paidAt: number | null
  received: Msat | null
  expiresAt: number | null
  preimage: string | null
}

export type ProviderPayment = Omit<LightningPaymentDetail, 'rawAssetId' | 'swap'> & {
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

export type ProviderPayInput =
  | { kind: 'bolt11'; request: string; amount?: Msat; options?: PayOptions }
  | { kind: 'asset-invoice'; wrapped: string; fromProviderAssetId: string }

// Ports

/** Keys and registration of a node. */
export interface LightningRegistrar {
  readonly provider: string
  readonly custody: LightningCustody
  /** How this registrar derives the node secret from the account secret. */
  readonly derivation: NodeDerivation
  /**
   * Finds the account's node, or registers one only when the provider has none. `created` tells
   * which happened.
   */
  attach(input: {
    endpoint: ProviderEndpoint
    account: AccountSecretAccess
  }): Promise<{ providerNodeId: string; credentials: NodeCredentials; created: boolean }>
  /** New credentials for the existing node (rejected credentials, expiry, endpoint change). */
  renew(input: {
    endpoint: ProviderEndpoint
    account: AccountSecretAccess
  }): Promise<{ providerNodeId: string; credentials: NodeCredentials }>
  /** For a node the provider reports as failed: delete it and register a new one, same key. */
  recreate(input: {
    endpoint: ProviderEndpoint
    account: AccountSecretAccess
    credentials: NodeCredentials
  }): Promise<{ providerNodeId: string; credentials: NodeCredentials }>
}

/** A live connection to one node. Rejects with a `LightningError` whose code the core reads. */
export interface LightningNode {
  /** Active: wakes a stopped node, which then reports `starting`. */
  phase(): Promise<Exclude<ProviderPhase, 'stopped'>>
  info(): Promise<LightningNodeInfo>
  assets(): Promise<ProviderAsset[]>
  funds(): Promise<NodeFunds>
  channels(): Promise<ProviderChannel[]>
  createInvoice(input: ProviderCreateInvoiceInput): Promise<ProviderInvoice>
  invoices(input?: { paymentHash?: string }): Promise<ProviderInvoice[]>
  /** Rejects with `invalid-request` when `request` is no valid BOLT11. */
  decode(request: string): Promise<DecodedBolt11>
  pay(input: ProviderPayInput): Promise<PaymentResult>
  payments(input?: { paymentHash?: string }): Promise<ProviderPayment[]>
  close(): void
}

export interface LightningNodeProvider {
  /** `account` lets a phone-signer provider derive keys; a custodial provider ignores it. */
  connect(input: {
    endpoint: ProviderEndpoint
    credentials: NodeCredentials
    account: AccountSecretAccess
  }): Promise<LightningNode>
  /** Passive: the stored phase; never wakes the node. */
  summary(input: {
    endpoint: ProviderEndpoint
    credentials: NodeCredentials
  }): Promise<{ phase: ProviderPhase }>
}

/** Where a chain's Lightning runs. */
export type LightningNetwork = {
  endpoint: ProviderEndpoint
  /** The network the node must report (`LightningNodeInfo.network`). */
  expectedNetwork: string
  isTestNetwork: boolean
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
  registrar: LightningRegistrar
  provider: LightningNodeProvider
  /** The scope's account secret, for the registrar and the provider. */
  accountSecret: (scope: LightningScope, chain: ChainRecord) => AccountSecretAccess
  assetIds: (chain: ChainRecord) => LightningAssetIds
  /**
   * Classifies Send input for the scope's account. Addresses need no node; a Lightning request is
   * decoded through `decode`, which rejects with `not-available` / `not-enabled` when the chain or
   * the account has no Lightning.
   */
  readPaymentInput: (
    scope: LightningScope,
    chain: ChainRecord,
    text: string,
    decode: (request: string) => Promise<DecodedBolt11>,
  ) => Promise<PaymentInput>
}

/** The provider a wallet core runs Lightning with (`CreateWalletCoreInput.lightning`). */
export type LightningSetup = {
  /** Where Lightning runs, per chain id; a chain without an entry has no Lightning. */
  endpoints: Readonly<Record<ChainId, ProviderEndpoint>>
  registrar: LightningRegistrar
  provider: LightningNodeProvider
}
