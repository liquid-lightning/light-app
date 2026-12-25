import type {
  LiquidActivityPage,
  LiquidAddressCheck,
  LiquidAssetBalance,
  LiquidSignedTransfer,
  ResolveLiquidWalletAccountInput,
} from './application/backends/LiquidWalletBackend'
import type { SpeedQuote } from './application/feeSpeeds'
import type { LiquidChainRecord } from './chains/LiquidChainRecord'
import type {
  LiquidEstimateMaxSendResult,
  LiquidSendTransferResult,
  LiquidTransferFee,
  LiquidTransferReview,
} from './domain/LiquidRpc'

export type LiquidReceiveAddress = {
  address: string
  index: number
  explicit: string
}

/** A transfer of the wallet's own screens: no `rawAssetId` is the policy asset (L-BTC). */
export type LiquidTransferInput = {
  amount: string
  fee?: LiquidTransferFee
  rawAssetId?: string
  recipientAddress: string
  sendAll?: boolean
}

export type LiquidQuotedTransferReview = LiquidTransferReview & { quotes: SpeedQuote[] }

export type LiquidEstimateMaxSendInput = {
  rawAssetId?: string
  recipientAddress: string
}

/** A Liquid account's wallet operations, for the family's wallet and its Lightning. */
export type LiquidAccountRuntime = {
  /** The decimals of `rawAssetId` on `chain`: the registry's, 0 for an asset it does not list. */
  assetDecimals: (chain: LiquidChainRecord, rawAssetId: string) => Promise<number>
  estimateMaxSend: (
    input: ResolveLiquidWalletAccountInput,
    estimate: LiquidEstimateMaxSendInput,
  ) => Promise<LiquidEstimateMaxSendResult>
  getActivity: (
    input: ResolveLiquidWalletAccountInput,
    rawAssetId: string | null,
    cursor: string | null,
  ) => Promise<LiquidActivityPage>
  getReceiveAddress: (input: ResolveLiquidWalletAccountInput) => Promise<LiquidReceiveAddress>
  /** Every transaction of the account's last scan, every asset's; none before the first. */
  getTxids: (input: ResolveLiquidWalletAccountInput) => Promise<ReadonlySet<string>>
  inspectTransfer: (
    input: ResolveLiquidWalletAccountInput,
    transfer: LiquidTransferInput,
  ) => Promise<LiquidQuotedTransferReview>
  parseAddress: (
    input: ResolveLiquidWalletAccountInput,
    value: string,
  ) => Promise<LiquidAddressCheck>
  /** The account's CAIP-10 account id as dapps know it (bip122 profile). */
  resolveDappAccountId: (input: ResolveLiquidWalletAccountInput) => Promise<string>
  /** Scans the account and reads its balance of each asset, the policy asset first. */
  scanPortfolio: (input: ResolveLiquidWalletAccountInput) => Promise<LiquidAssetBalance[]>
  /**
   * Builds, signs and broadcasts, handing the signed transaction to `onSigned` before
   * broadcasting it. It rejects with a `WalletRpcError` whose `data.stage` names the failed step.
   */
  sendTransfer: (
    input: ResolveLiquidWalletAccountInput,
    transfer: LiquidTransferInput,
    onSigned: (signed: LiquidSignedTransfer) => void | Promise<void>,
  ) => Promise<LiquidSendTransferResult>
  /** Broadcasts a transaction `sendTransfer` signed; it rejects at stage `broadcast`. */
  rebroadcastTransfer: (
    input: ResolveLiquidWalletAccountInput,
    hex: string,
  ) => Promise<LiquidSendTransferResult>
}
