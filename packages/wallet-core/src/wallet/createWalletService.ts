import type {
  ChainFamilyRegistry,
  ChainFamilyWallet,
  FamilyScope,
} from '../chains/ChainFamilyModule'
import type { ChainId, ChainRecord, ChainRecordOf } from '../chains/ChainRecord'
import type { ChainFamily } from '../chains/families'
import { WALLET_RPC_ERROR_REASONS, WalletRpcInvalidParamsError } from '../wallet-rpc/errors'
import { familyFeeOf } from './familyFee'
import type { KeyedSend } from './keyedSend'
import type { TransactionLabels } from './transactionLabels'
import type {
  ActivityPage,
  EstimateMaxSendInput,
  EstimateMaxSendResult,
  GetActivityInput,
  HeldTransaction,
  InspectTransferInput,
  PaymentRequestResult,
  PortfolioData,
  ReceiveAddress,
  SendTransferInput,
  SendTransferResult,
  TransferReview,
  WalletScope,
} from './types'

/**
 * The same flows for every chain family, each for one (account, chain) scope: the chain's
 * family serves it. Rejects for an unknown chain or account group, and while locked.
 */
export type WalletService = {
  /** A fresh address to receive on. */
  receiveAddress: (scope: WalletScope) => Promise<ReceiveAddress>
  /** An address or payment URI as a transfer on the scope's chain would read it. */
  parsePaymentInput: (scope: WalletScope, text: string) => Promise<PaymentRequestResult>
  /** The transfer as it would be sent, quoted at each fee speed. */
  inspectTransfer: (scope: WalletScope, input: InspectTransferInput) => Promise<TransferReview>
  estimateMaxSend: (
    scope: WalletScope,
    input: EstimateMaxSendInput,
  ) => Promise<EstimateMaxSendResult>
  /**
   * Builds, signs and broadcasts; the transaction's coins stay held until a scan sees it. Keys
   * are per scope, with the rules of `KeyedSend`. Rejects with a `WalletRpcError` whose
   * `data.stage` (`SendTransferStage`) names the failed step.
   */
  sendTransfer: (scope: WalletScope, input: SendTransferInput) => Promise<SendTransferResult>
  /** A page of the account's transactions on the chain, with the labels of the ones it made. */
  activity: (scope: WalletScope, input: GetActivityInput) => Promise<ActivityPage>
  /** Transactions signed for a dapp and not yet seen on chain; their coins stay held. */
  heldTransactions: {
    /** None on a chain whose family never holds a signed transaction. */
    list: (scope: WalletScope) => Promise<HeldTransaction[]>
    /** Stops holding a signed transaction the dapp will not broadcast. */
    release: (scope: WalletScope, txid: string) => Promise<void>
  }
}

export type WalletServiceDependencies = {
  families: ChainFamilyRegistry
  /** Every chain the wallet knows. Rejects while locked. */
  listChains: () => Promise<readonly ChainRecord[]>
  keyedSend: KeyedSend
  labels: TransactionLabels
  /** The chain was read past the scope's balance, which is to be read again. */
  outdateBalance: (scope: WalletScope) => void
}

type FamilyRun<R> = <F extends ChainFamily>(
  wallet: ChainFamilyWallet<F>,
  scope: FamilyScope<F>,
) => Promise<R>

export function createWalletService({
  families,
  keyedSend,
  labels,
  listChains,
  outdateBalance,
}: WalletServiceDependencies): WalletService & {
  /**
   * The scan of the scope's portfolio through its chain's family, once the chain is known.
   * Rejects for an unknown chain and while locked.
   */
  portfolioScan: (scope: WalletScope) => Promise<() => Promise<PortfolioData>>
} {
  const chainOf = async (chainId: ChainId): Promise<ChainRecord> => {
    const chain = (await listChains()).find(candidate => candidate.id === chainId)

    if (!chain) {
      throw new WalletRpcInvalidParamsError(
        'Unknown chain.',
        { chainId },
        WALLET_RPC_ERROR_REASONS.UNSUPPORTED_CHAIN,
      )
    }

    return chain
  }

  const runOn = <F extends ChainFamily, R>(
    chain: ChainRecordOf<F>,
    { accountGroupId }: WalletScope,
    run: FamilyRun<R>,
  ): Promise<R> => run(families[chain.family].wallet, { accountGroupId, chain })

  /** Runs `run` on the wallet of the scope's chain's family. */
  const withWallet = async <R>(scope: WalletScope, run: FamilyRun<R>): Promise<R> =>
    runOn(await chainOf(scope.chainId), scope, run)

  /**
   * `withWallet` for a flow that scans the chain for itself: what it quotes, or refuses, may
   * count coins the balance shown does not know of.
   */
  const withScan = async <R>(scope: WalletScope, run: FamilyRun<R>): Promise<R> => {
    try {
      return await withWallet(scope, run)
    } finally {
      outdateBalance(scope)
    }
  }

  return {
    activity: async (scope, input) =>
      labels.labelPage(
        scope.chainId,
        await withWallet(scope, (wallet, familyScope) => wallet.activity(familyScope, input)),
      ),
    estimateMaxSend: (scope, input) =>
      withScan(scope, (wallet, familyScope) => wallet.estimateMaxSend(familyScope, input)),
    heldTransactions: {
      list: scope =>
        withWallet(
          scope,
          async (wallet, familyScope) => (await wallet.heldTransactions?.list(familyScope)) ?? [],
        ),
      release: (scope, txid) =>
        withWallet(scope, async (wallet, familyScope) => {
          await wallet.heldTransactions?.release(familyScope, txid)
        }),
    },
    inspectTransfer: (scope, input) =>
      withScan<TransferReview>(scope, (wallet, familyScope) =>
        wallet.inspectTransfer(familyScope, input),
      ),
    parsePaymentInput: (scope, text) =>
      withWallet<PaymentRequestResult>(scope, (wallet, familyScope) =>
        wallet.parsePaymentInput(familyScope, text),
      ),
    receiveAddress: scope =>
      withWallet<ReceiveAddress>(scope, (wallet, familyScope) =>
        wallet.receiveAddress(familyScope),
      ),
    async portfolioScan(scope) {
      const chain = await chainOf(scope.chainId)

      return () =>
        runOn<ChainFamily, PortfolioData>(chain, scope, (wallet, familyScope) =>
          wallet.scanPortfolio(familyScope),
        )
    },
    sendTransfer: (scope, { fee, idempotencyKey, ...transfer }) =>
      withWallet(scope, (wallet, familyScope) =>
        keyedSend({
          idempotencyKey,
          rebroadcast: signed => wallet.rebroadcast(familyScope, signed),
          scope: JSON.stringify([scope.accountGroupId, scope.chainId]),
          send: onSigned =>
            wallet.sendTransfer(
              familyScope,
              { ...transfer, fee: familyFeeOf(familyScope.chain.family, fee) },
              onSigned,
            ),
        }),
      ),
  }
}
