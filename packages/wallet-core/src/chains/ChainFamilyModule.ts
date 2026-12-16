import type { ZodType } from 'zod'

import type { RegisteredAccountTypeAdapter } from '../accounts/account-registry/adapters/AccountTypeAdapter'
import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { LightningChainAdapter } from '../lightning/chainAdapter'
import type {
  ActivityPage,
  EstimateMaxSendInput,
  EstimateMaxSendResult,
  GetActivityInput,
  HeldTransaction,
  InspectTransferInput,
  PaymentRequestResult,
  PortfolioData,
  PricedTransferInput,
  ReceiveAddress,
  SendTransferResult,
  SignedTransfer,
  TransferReview,
} from '../wallet/types'
import type { ChainDraftOf, ChainId, ChainRecordOf } from './ChainRecord'
import type { ChainFamily, ChainFamilyModels } from './families'
import type { FamilyDapps } from './FamilyDapps'

/** One account on one chain of the family, the chain already resolved. */
export type FamilyScope<F extends ChainFamily> = {
  accountGroupId: AccountGroupId
  chain: ChainRecordOf<F>
}

/** The flows every family gives, always for one (account, chain) scope. */
export type ChainFamilyWallet<F extends ChainFamily> = {
  scanPortfolio: (scope: FamilyScope<F>) => Promise<PortfolioData<F>>
  /** A fresh address to receive on. */
  receiveAddress: (scope: FamilyScope<F>) => Promise<ReceiveAddress<F>>
  /** An address or payment URI as a transfer would read it, by the account's address rules. */
  parsePaymentInput: (scope: FamilyScope<F>, text: string) => Promise<PaymentRequestResult<F>>
  /** The transfer as it would be sent, quoted at each fee speed. */
  inspectTransfer: (
    scope: FamilyScope<F>,
    transfer: InspectTransferInput,
  ) => Promise<TransferReview<F>>
  estimateMaxSend: (
    scope: FamilyScope<F>,
    input: EstimateMaxSendInput,
  ) => Promise<EstimateMaxSendResult>
  /**
   * Builds, signs, hands the signed transaction to `onSigned` before broadcasting it, and
   * broadcasts. Rejects with a `WalletRpcError` whose `data.stage` names the failed step.
   */
  sendTransfer: (
    scope: FamilyScope<F>,
    transfer: PricedTransferInput<F>,
    onSigned: (signed: SignedTransfer) => void,
  ) => Promise<SendTransferResult>
  /** Broadcasts a transaction `sendTransfer` signed; it rejects at stage `broadcast`. */
  rebroadcast: (scope: FamilyScope<F>, signed: SignedTransfer) => Promise<SendTransferResult>
  /** A page of the account's transactions, newest first. */
  activity: (scope: FamilyScope<F>, input: GetActivityInput) => Promise<ActivityPage>
  /** Set by families that sign for dapps without broadcasting. */
  heldTransactions?: {
    list: (scope: FamilyScope<F>) => Promise<HeldTransaction[]>
    /** Stops holding a signed transaction the dapp will not broadcast. */
    release: (scope: FamilyScope<F>, txid: string) => Promise<void>
  }
}

/** Everything one family supplies; the rest of the wallet never branches on the family. */
export type ChainFamilyModule<F extends ChainFamily> = {
  family: F

  /** The networks every wallet has and cannot remove. */
  builtInChains: readonly ChainRecordOf<F>[]
  /** What a network's `settings` must be, for user-added and stored networks. */
  chainSettingsSchema: ZodType<ChainFamilyModels[F]['chainSettings']>
  /**
   * The CAIP-2 id of the network a chain's settings reach, read from the network itself; it
   * rejects a backend of another family. `previous` is the stored record an edit replaces.
   * Rejects with a `ChainSettingsError`.
   */
  identifyChain: (chain: ChainDraftOf<F>, previous?: ChainRecordOf<F>) => Promise<ChainId>

  /**
   * Materializes the family's chain account of an account group; the wallet's one account
   * registry is built from every family's.
   */
  accountType: RegisteredAccountTypeAdapter

  wallet: ChainFamilyWallet<F>

  /** Set by a family that keeps data of an account group (in the vault): forgets all of it. */
  purgeAccount?: (accountGroupId: AccountGroupId) => Promise<void>

  /** Set when the family serves dapps on its chains. */
  dapps?: FamilyDapps<F>
  /** Set when the family offers Lightning on some of its chains: its chain parts. */
  lightning?: LightningChainAdapter<F>
}

/** One module per family: adding a family to `ChainFamilyModels` fails here until it has one. */
export type ChainFamilyRegistry = { [F in ChainFamily]: ChainFamilyModule<F> }
