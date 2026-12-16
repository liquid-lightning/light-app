/**
 * The dapp methods of the wallet's Lightning, grouped under `lightning.` so they never mix with a
 * chain family's own methods. They are served in the CAIP-217 scope of a chain whose Lightning the
 * wallet's provider runs (a Liquid chain today), next to that chain's methods, and run on the
 * session's default account. The set follows Nostr Wallet Connect (NIP-47: `get_info`,
 * `get_balance`, `make_invoice`, `lookup_invoice`, `pay_invoice`) and WebLN (`signMessage`,
 * `verifyMessage`), with assets added: an asset is a CAIP-19 id, and every amount is a decimal
 * string of thousandths of the asset's base unit (msat for the native asset).
 */

export const LIGHTNING_WALLET_RPC_METHODS = {
  GET_INFO: 'lightning.getInfo',
  GET_BALANCE: 'lightning.getBalance',
  MAKE_INVOICE: 'lightning.makeInvoice',
  LOOKUP_INVOICE: 'lightning.lookupInvoice',
  PAY_INVOICE: 'lightning.payInvoice',
  SIGN_MESSAGE: 'lightning.signMessage',
  VERIFY_MESSAGE: 'lightning.verifyMessage',
} as const

export type LightningWalletRpcMethod =
  (typeof LIGHTNING_WALLET_RPC_METHODS)[keyof typeof LIGHTNING_WALLET_RPC_METHODS]

/** Thousandths of an asset's base unit as a decimal string (msat for the native asset). */
export type LightningRpcAmount = string

export type LightningGetInfoResult = {
  /** The node's public key (hex). */
  nodeId: string
  alias: string | null
  /** The node's color, hex without `#`. */
  color: string
  /** The network the node runs, as the provider names it (`liquid-testnet`). */
  network: string
  blockHeight: number
  /** The Lightning methods the wallet serves on this chain. */
  methods: LightningWalletRpcMethod[]
}

export type LightningRpcBalance = {
  /** CAIP-19. */
  assetId: string
  symbol: string
  name: string
  precision: number
  isNative: boolean
  /** What the node can pay now. */
  canSend: LightningRpcAmount
  /** What the node can be paid now. */
  canReceive: LightningRpcAmount
}

export type LightningGetBalanceResult = {
  balances: LightningRpcBalance[]
}

export type LightningMakeInvoiceParams = {
  /** Required for an issued asset; absent: any amount (native asset only). */
  amount?: LightningRpcAmount
  /** CAIP-19; absent: the native asset. */
  assetId?: string
  description?: string
  /** Seconds until the invoice expires; native asset only. */
  expiry?: number
}

export type LightningMakeInvoiceResult = {
  /** The BOLT11 invoice, or the wrapped asset invoice for an issued asset. */
  invoice: string
  paymentHash: string
  assetId: string
  amount: LightningRpcAmount | null
  description: string | null
  /** Unix ms. */
  createdAt: number | null
  /** Unix ms. */
  expiresAt: number | null
}

export type LightningLookupInvoiceParams = {
  /** Hex, 32 bytes. */
  paymentHash: string
}

/** An invoice this node issued (NIP-47 `incoming`), or a payment it made (`outgoing`). Times are Unix ms. */
export type LightningLookupInvoiceResult =
  | {
      type: 'incoming'
      paymentHash: string
      assetId: string
      state: 'unpaid' | 'paid' | 'expired'
      invoice: string
      amount: LightningRpcAmount | null
      received: LightningRpcAmount | null
      description: string | null
      preimage: string | null
      createdAt: number | null
      paidAt: number | null
      expiresAt: number | null
    }
  | {
      type: 'outgoing'
      paymentHash: string
      assetId: string
      state: 'pending' | 'complete' | 'failed'
      amount: LightningRpcAmount | null
      fee: LightningRpcAmount | null
      description: string | null
      preimage: string | null
      createdAt: number
      completedAt: number | null
    }

export type LightningPayInvoiceParams = {
  /** A BOLT11 invoice, a BOLT12 offer or invoice, or a wrapped asset invoice. */
  invoice: string
  /** Only for a request without an amount of its own (BOLT11 or BOLT12, native asset). */
  amount?: LightningRpcAmount
}

/**
 * `pending`: the payment is still in flight; `lightning.lookupInvoice` tells its outcome later. A
 * failed payment is an error (`lightning_payment_failed`).
 */
export type LightningPayInvoiceResult =
  | { status: 'complete'; paymentHash: string; preimage: string; fee: LightningRpcAmount | null }
  | { status: 'pending'; paymentHash: string }

export type LightningSignMessageParams = {
  message: string
}

export type LightningSignMessageResult = {
  message: string
  /** zbase32, as Lightning nodes sign messages (`signmessage`). */
  signature: string
}

export type LightningVerifyMessageParams = {
  message: string
  /** zbase32. */
  signature: string
  /** Hex; absent: the key is recovered from the signature and must be a node the wallet's node knows. */
  nodeId?: string
}

export type LightningVerifyMessageResult = {
  valid: boolean
  /** The signing node's public key (hex). */
  nodeId: string
}
