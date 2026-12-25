import type {
  AccountGroupId,
  KeySourceId,
} from '../../../../accounts/account-registry/model/identifiers'
import type { KeyManagerState, UpdateKeyManagerState } from '../../../../key-manager/types'
import type { SignedHold } from '../../../../wallet/sentTransactions'
import type { TransactionNote } from '../../../../wallet/types'
import type { LiquidChainRecord } from '../../chains/LiquidChainRecord'
import type { LiquidAssetId, LiquidAssetMetadata } from '../../domain/LiquidAsset'
import type { LiquidChainId } from '../../domain/LiquidChain'
import type {
  LiquidEstimateMaxSendParams,
  LiquidEstimateMaxSendResult,
  LiquidGetWalletDescriptorParams,
  ParsedLiquidSendTransferParams,
  LiquidSendTransferResult,
  LiquidTransferFee,
  LiquidTransferQuote,
  LiquidTransferReview,
  LiquidUTXO,
  LiquidWalletDescriptorEntry,
} from '../../domain/LiquidRpc'
import type {
  LiquidSignMessageResult,
  LiquidSignMessageReview,
  ParsedLiquidSignMessageParams,
} from '../../domain/message/types'
import type {
  LiquidSignPsetResult,
  LiquidSignPsetReview,
  ReviewedLiquidSignPsetParams,
} from '../../domain/pset/types'

export type LiquidWalletAccount = {
  accountGroupId?: AccountGroupId
  accountGroupIndex?: number
  accountIdentifier: string
  keySourceId?: KeySourceId
  chain: LiquidChainRecord
  chainId: LiquidChainId
  descriptor: string
  dwid: string
  implementation: unknown
  policyAssetId: LiquidAssetId
  rawPolicyAssetId: string
}

/** A transfer signed and finalized, ready to broadcast as is. */
export type LiquidSignedTransfer = {
  hex: string
  txid: string
}

export type ResolveLiquidWalletAccountInput = {
  accountGroupId?: AccountGroupId
  accountGroupIndex?: number
  chain: LiquidChainRecord
  keyManagerState: KeyManagerState
  keySourceId?: KeySourceId
  updateKeyManagerState?: UpdateKeyManagerState
}

export type LiquidActivityEntry = {
  /** Signed: what the transaction added to or took from this account, per asset. */
  changes: { amountSats: string; rawAssetId: string }[]
  feeSats: string
  timestamp: number | null
  txid: string
}

export type LiquidActivityPage = {
  items: LiquidActivityEntry[]
  /** The wallet was scanned; before, there are no items to read. */
  isScanned: boolean
  nextCursor: string | null
}

export type LiquidAssetBalance = {
  amountSats: string
  decimals: number
  isNative: boolean
  metadata: LiquidAssetMetadata
  name: string
  rawAssetId: string
  symbol: string
}

export type LiquidBlindingSecrets = {
  asset: string
  assetBlindingFactor: string
  value: number
  valueBlindingFactor: string
}

export type LiquidUtxoSnapshot = {
  address: string
  amountSats: string
  blindingSecrets?: LiquidBlindingSecrets
  confidential: boolean
  derivationPath?: string
  rawAssetId: string
  scriptPubKey: string
  spendable: boolean
  txid: string
  txOut: string
  vout: number
}

/** A wallet output with its blinding secrets and key path. Never sent to a dapp. */
export type LiquidFundingUtxo = LiquidUTXO & {
  blindingSecrets?: LiquidBlindingSecrets
  derivationPath?: string
}

export type LiquidWalletSnapshot = {
  assets: LiquidAssetBalance[]
  utxos: LiquidUtxoSnapshot[]
}

/** A recipient address as a transfer would read it: `address` is its normalized form. */
export type LiquidAddressCheck =
  | { address: string; isConfidential: boolean; status: 'valid' }
  | { status: 'invalid' }
  | { status: 'wrong-network' }

export type LiquidWalletBackend = {
  estimateMaxSend: (
    account: LiquidWalletAccount,
    params: LiquidEstimateMaxSendParams,
    rawAssetId: string,
  ) => Promise<LiquidEstimateMaxSendResult>
  getActivity: (account: LiquidWalletAccount, rawAssetId: string | null) => LiquidActivityEntry[]
  getAddress: (account: LiquidWalletAccount, index: number) => { address: string; explicit: string }
  getBalance: (account: LiquidWalletAccount, rawAssetId: string) => string
  getReceiveAddress: (account: LiquidWalletAccount) => { address: string; index: number }
  getSigningAddress: (account: LiquidWalletAccount) => {
    address: string
    index: number
    explicit: string
  }
  getDescriptorEntries: (
    account: LiquidWalletAccount,
    params: LiquidGetWalletDescriptorParams,
  ) => Promise<LiquidWalletDescriptorEntry[]>
  getUtxos: (account: LiquidWalletAccount, rawAssetId: string) => LiquidUTXO[]
  getExplicitUtxos: (account: LiquidWalletAccount, rawAssetId: string) => LiquidUTXO[]
  getFundingUtxos: (account: LiquidWalletAccount, rawAssetId: string) => LiquidFundingUtxo[]
  getTipHeight: (account: LiquidWalletAccount) => number
  inspectTransfer: (
    account: LiquidWalletAccount,
    params: ParsedLiquidSendTransferParams,
    rawAssetId: string,
  ) => Promise<LiquidTransferReview>
  inspectMessageSigning: (
    account: LiquidWalletAccount,
    params: ParsedLiquidSignMessageParams,
  ) => Promise<LiquidSignMessageReview>
  parseAddress: (account: LiquidWalletAccount, value: string) => LiquidAddressCheck
  resolveAccount: (input: ResolveLiquidWalletAccountInput) => Promise<LiquidWalletAccount>
  quoteTransfer: (
    account: LiquidWalletAccount,
    params: ParsedLiquidSendTransferParams,
    rawAssetId: string,
    feeRateSatPerKvb: number,
  ) => Promise<LiquidTransferQuote>
  /** Builds, signs and broadcasts in one step (a dapp's send). */
  sendTransfer: (
    account: LiquidWalletAccount,
    params: ParsedLiquidSendTransferParams,
    rawAssetId: string,
    fee?: LiquidTransferFee,
    note?: TransactionNote,
  ) => Promise<LiquidSendTransferResult>
  /** The unsigned transfer (PSET, base64) at the reviewed fee; refused if the fee moved. */
  buildTransfer: (
    account: LiquidWalletAccount,
    params: ParsedLiquidSendTransferParams,
    rawAssetId: string,
    fee?: LiquidTransferFee,
  ) => Promise<string>
  signTransfer: (account: LiquidWalletAccount, psetBase64: string) => Promise<LiquidSignedTransfer>
  /**
   * Broadcasts a signed transfer, again or for the first time; a transaction the backend
   * already has counts as sent. A `TransactionRefusedError` means it was not sent; after any
   * other failure it may have been, and its coins stay held as if it was.
   */
  broadcastTransfer: (account: LiquidWalletAccount, hex: string) => Promise<string>
  signMessage: (
    account: LiquidWalletAccount,
    params: ParsedLiquidSignMessageParams,
  ) => Promise<LiquidSignMessageResult>
  blindAndInspectPset: (
    account: LiquidWalletAccount,
    psetBase64: string,
  ) => Promise<LiquidSignPsetReview>
  signPset: (
    account: LiquidWalletAccount,
    params: ReviewedLiquidSignPsetParams,
    signedFor: SignedHold,
  ) => Promise<LiquidSignPsetResult>
  syncAccount: (account: LiquidWalletAccount) => Promise<void>
}
