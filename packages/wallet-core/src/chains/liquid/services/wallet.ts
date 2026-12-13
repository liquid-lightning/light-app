import type {
  ActivityPage,
  EstimateMaxSendInput,
  EstimateMaxSendResult,
  GetActivityInput,
  HeldTransaction,
  ReceiveAddress,
  SendTransferInput,
  SendTransferResult,
  TransferReview,
} from '../../../accounts/types'
import type { SentTransactions } from '../adapters/lwk/wallet/sentTransactions'
import type { TransactionLabels } from '../application/transactionLabels'
import type { LiquidChainGroup } from '../contract'
import type { LiquidAccounts } from './accounts'

/** The selected Liquid account's wallet (was the extension's `liquidWallet` background). */
export type LiquidWallet = {
  estimateMaxSend: (input: EstimateMaxSendInput) => Promise<EstimateMaxSendResult>
  /** A page of activity of the last scanned portfolio, with the dapp labels of its transactions. */
  getActivity: (input: GetActivityInput) => Promise<ActivityPage>
  getReceiveAddress: () => Promise<ReceiveAddress>
  /** The transfer as it would be sent, quoted at each fee speed. */
  inspectTransfer: (input: SendTransferInput) => Promise<TransferReview>
  /** Transactions signed for a dapp and not yet seen on chain; their coins stay held. */
  listHeldTransactions: () => Promise<HeldTransaction[]>
  /** Stops holding a signed transaction the dapp will not broadcast. */
  releaseHeldTransaction: (txid: string) => Promise<void>
  /** Builds, signs and broadcasts; the transaction's coins stay held until a scan sees it. */
  sendTransfer: (input: SendTransferInput) => Promise<SendTransferResult>
}

export type LiquidWalletDependencies = {
  accounts: LiquidAccounts
  chainGroup: LiquidChainGroup
  labels: TransactionLabels
  sentTransactions: SentTransactions
}

export function createLiquidWallet({
  accounts,
  chainGroup: { accountRuntime },
  labels,
  sentTransactions,
}: LiquidWalletDependencies): LiquidWallet {
  const selectedInput = async () => (await accounts.selected()).input

  return {
    estimateMaxSend: async input => accountRuntime.estimateMaxSend(await selectedInput(), input),

    async getActivity({ cursor, rawAssetId }) {
      const [page, labelsByTxid] = await Promise.all([
        accountRuntime.getActivity(await selectedInput(), rawAssetId, cursor),
        labels.read(),
      ])

      return {
        ...page,
        items: page.items.map(item =>
          labelsByTxid[item.txid] === undefined
            ? item
            : { ...item, label: labelsByTxid[item.txid] },
        ),
      }
    },

    getReceiveAddress: async () => accountRuntime.getReceiveAddress(await selectedInput()),

    inspectTransfer: async input => accountRuntime.inspectTransfer(await selectedInput(), input),

    async listHeldTransactions() {
      const { accountGroupId, input } = await accounts.selected()

      return sentTransactions.signedFor(input.chain, accountGroupId)
    },

    releaseHeldTransaction: async txid => sentTransactions.release(txid),

    sendTransfer: async input => accountRuntime.sendTransfer(await selectedInput(), input),
  }
}
