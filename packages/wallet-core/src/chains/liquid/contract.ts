import type { ChainGroup } from '../ChainGroup'
import type {
  LiquidActivityPage,
  LiquidAddressCheck,
  LiquidAssetBalance,
  LiquidSignedTransfer,
  LiquidUtxoSnapshot,
  ResolveLiquidWalletAccountInput,
} from './application/backends/LiquidWalletBackend'
import type { LiquidWalletRpcContext } from './application/LiquidRpcContext'
import type { LiquidChainRecord } from './chains/LiquidChainRecord'
import type {
  LiquidEstimateMaxSendResult,
  LiquidSendTransferResult,
  LiquidTransferFee,
  LiquidTransferQuote,
  LiquidTransferReview,
} from './domain/LiquidRpc'

export type LiquidReceiveAddress = {
  address: string
  index: number
  explicit: string
}

export type LiquidPortfolio = {
  assets: LiquidAssetBalance[]
  utxos: LiquidUtxoSnapshot[]
}

export type LiquidScanTarget = {
  chain: LiquidChainRecord
  descriptor: string
}

export type LiquidPopupTransferInput = {
  amount: string
  fee?: LiquidTransferFee
  rawAssetId?: string
  recipientAddress: string
  sendAll?: boolean
}

export type LiquidPopupTransferReview = LiquidTransferReview & {
  quotes: (LiquidTransferQuote & { targetBlocks: number })[]
}

export type LiquidPopupEstimateMaxSendInput = {
  rawAssetId?: string
  recipientAddress: string
}

export type LiquidAccountRuntime = {
  estimateMaxSend: (
    input: ResolveLiquidWalletAccountInput,
    estimate: LiquidPopupEstimateMaxSendInput,
  ) => Promise<LiquidEstimateMaxSendResult>
  getActivity: (
    input: ResolveLiquidWalletAccountInput,
    rawAssetId: string | null,
    cursor: string | null,
  ) => Promise<LiquidActivityPage>
  getReceiveAddress: (input: ResolveLiquidWalletAccountInput) => Promise<LiquidReceiveAddress>
  inspectTransfer: (
    input: ResolveLiquidWalletAccountInput,
    transfer: LiquidPopupTransferInput,
  ) => Promise<LiquidPopupTransferReview>
  parseAddress: (
    input: ResolveLiquidWalletAccountInput,
    value: string,
  ) => Promise<LiquidAddressCheck>
  /** The account's CAIP-10 account id as dapps know it (bip122 profile). */
  resolveDappAccountId: (input: ResolveLiquidWalletAccountInput) => Promise<string>
  resolveScanTarget: (input: ResolveLiquidWalletAccountInput) => Promise<LiquidScanTarget>
  scanPortfolio: (target: LiquidScanTarget) => Promise<LiquidPortfolio>
  /**
   * Builds, signs and broadcasts, handing the signed transaction to `onSigned` before
   * broadcasting it. It rejects with a `WalletRpcError` whose `data.stage` names the failed step.
   */
  sendTransfer: (
    input: ResolveLiquidWalletAccountInput,
    transfer: LiquidPopupTransferInput,
    onSigned: (signed: LiquidSignedTransfer) => void,
  ) => Promise<LiquidSendTransferResult>
  /** Broadcasts a transaction `sendTransfer` signed; it rejects at stage `broadcast`. */
  rebroadcastTransfer: (
    input: ResolveLiquidWalletAccountInput,
    hex: string,
  ) => Promise<LiquidSendTransferResult>
}

export type LiquidChainGroup = ChainGroup<LiquidWalletRpcContext, LiquidChainRecord> & {
  accountRuntime: LiquidAccountRuntime
}
