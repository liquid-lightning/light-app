import type { FamilyScope } from '../chains/ChainFamilyModule'
import type { ChainRecordOf } from '../chains/ChainRecord'
import type { ChainFamily } from '../chains/families'
import type {
  ActivityPage,
  AssetId,
  SendTransferResult,
  SignedTransfer,
  TransferReview,
} from '../wallet/types'
import type { LightningWalletAction, Msat, ProviderNativeAsset } from './contract'

/** The network a chain's Lightning runs on. */
export type LightningNetwork = {
  /** The network the node must report (`LightningNodeInfo.network`). */
  expectedNetwork: string
  /** The network's BOLT11 prefix (`lnbc` on Bitcoin mainnet). */
  invoicePrefix: string
  isTestNetwork: boolean
  /** The chain's target block interval: dates a node transaction by its depth. */
  blockIntervalSecs: number
}

/** A chain's assets as the provider names them and as the wallet does (CAIP-19), both ways. */
export type LightningAssetIds = {
  /** The chain's native asset, which BOLT11 invoices are in. */
  native: AssetId
  /** How the provider names the native asset. */
  providerNative: ProviderNativeAsset
  /** Rejects with `provider` when the id names no asset the chain can hold. */
  toWallet: (providerAssetId: string) => AssetId
  /** Rejects with `invalid-request` for an asset of another chain. */
  toProvider: (assetId: AssetId) => string
}

/** A move between the wallet and the node, in the wallet's base units. */
export type LightningWalletTransfer = {
  amount: string
  assetId: AssetId
  recipientAddress: string
  sendAll?: boolean
}

/**
 * The account's own wallet on the chain, for moves between it and the node. Every method works for
 * the scope's account, selected or not.
 */
export type LightningWalletSide<F extends ChainFamily> = {
  inspectSend: (scope: FamilyScope<F>, input: LightningWalletTransfer) => Promise<TransferReview<F>>
  /**
   * Signs at the wallet's default speed, waits for `onSigned` to keep the transaction, then
   * broadcasts it: whatever happens after, `broadcast` sends that same transaction again. A
   * rejecting `onSigned` broadcasts nothing.
   */
  send: (
    scope: FamilyScope<F>,
    input: LightningWalletTransfer,
    onSigned: (signed: SignedTransfer) => Promise<void>,
  ) => Promise<SendTransferResult>
  /** Broadcasts a transaction `send` signed; one the network already has counts as sent. */
  broadcast: (scope: FamilyScope<F>, signed: SignedTransfer) => Promise<SendTransferResult>
  /** Whether `send` or `broadcast` rejecting with `error` may have broadcast the transaction. */
  sendMayHaveBroadcast: (error: unknown) => boolean
  /** A fresh receive address of the scope's wallet, in a form the node can pay. */
  receiveAddress: (scope: FamilyScope<F>) => Promise<string>
  /** Labels a wallet transaction on `chain` `{ origin: LIGHTNING_LABEL_ORIGIN, action }`. */
  label: (chain: ChainRecordOf<F>, txid: string, action: LightningWalletAction) => Promise<void>
  /** Every txid of the scope's wallet activity, every asset's. */
  knownTxids: (scope: FamilyScope<F>) => Promise<ReadonlySet<string>>
  /** A page of the scope's wallet activity with labels: `assetId`'s, or every asset's (null). */
  activityPage: (
    scope: FamilyScope<F>,
    cursor: string | null,
    assetId: AssetId | null,
  ) => Promise<ActivityPage>
}

/** What the account's address rules say of a Send field's text. */
export type LightningAddressCheck =
  | { status: 'valid'; address: string }
  | { status: 'wrong-network' }
  | { status: 'invalid' }

/**
 * What a chain family offering Lightning adds (`ChainFamilyModule.lightning`): only the chain's
 * parts. The provider (nodes, invoices, payments) is the wallet's one Lightning provider, shared by
 * every family.
 */
export type LightningChainAdapter<F extends ChainFamily> = {
  /** The Lightning network of `chain`; null when it has none. */
  network: (chain: ChainRecordOf<F>) => LightningNetwork | null
  assetIds: (chain: ChainRecordOf<F>) => LightningAssetIds
  /**
   * `amount` in the chain's base units, what its wallet and on-chain sends take; rejects with
   * `invalid-request` when it is no whole number of them.
   */
  toBaseUnits: (amount: Msat) => string
  wallet: LightningWalletSide<F>
  /** How the Send field tells an address of the chain from a Lightning request. */
  sendInput: {
    /** Payment URI schemes whose `lightning` parameter carries a Lightning request. */
    uriSchemes: readonly string[]
    /** The account's address rules on the chain; needs no node. */
    readAddress: (scope: FamilyScope<F>, text: string) => Promise<LightningAddressCheck>
  }
}
