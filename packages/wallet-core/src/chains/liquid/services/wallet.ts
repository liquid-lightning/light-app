import type {
  ActivityPage,
  EstimateMaxSendInput,
  EstimateMaxSendResult,
  GetActivityInput,
  HeldTransaction,
  InspectTransferInput,
  ParseAddressResult,
  ReceiveAddress,
  SendTransferInput,
  SendTransferResult,
  TransferReview,
} from '../../../accounts/types'
import {
  type SentTransactions,
  TransactionRefusedError,
} from '../adapters/lwk/wallet/sentTransactions'
import type {
  LiquidSignedTransfer,
  ResolveLiquidWalletAccountInput,
} from '../application/backends/LiquidWalletBackend'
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
  inspectTransfer: (input: InspectTransferInput) => Promise<TransferReview>
  /** Transactions signed for a dapp and not yet seen on chain; their coins stay held. */
  listHeldTransactions: () => Promise<HeldTransaction[]>
  /** Stops holding a signed transaction the dapp will not broadcast. */
  releaseHeldTransaction: (txid: string) => Promise<void>
  /** Whether the selected chain can pay `value`, by the address rules a transfer applies. */
  parseAddress: (value: string) => Promise<ParseAddressResult>
  /**
   * Builds, signs and broadcasts; the transaction's coins stay held until a scan sees it. A key
   * in flight joins that send and a key already sent returns its txid without sending again.
   * Once signed, the key is bound to that transaction: if its broadcast fails without a refusal
   * (`TransactionRefusedError`), a retry with the key broadcasts the same transaction again.
   * A send failing before it was signed, or refused, forgets its key, so a retry with it sends
   * anew. A lock or reset forgets every key. Rejects with a `WalletRpcError` whose `data.stage`
   * (`SendTransferStage`) names the failed step.
   */
  sendTransfer: (input: SendTransferInput) => Promise<SendTransferResult>
}

/**
 * Sends `transfer` from the account `account` resolves to, once per idempotency key within
 * `scope`: the same key in two scopes names two sends. Joins, rebroadcasts and forgets keys as
 * `LiquidWallet.sendTransfer` describes; a lock forgets every key of every scope.
 */
export type LiquidKeyedSend = (input: {
  scope: string
  transfer: SendTransferInput
  account: () => Promise<ResolveLiquidWalletAccountInput>
}) => Promise<SendTransferResult>

type KeyedSend = {
  sending?: Promise<SendTransferResult>
  signed?: { input: ResolveLiquidWalletAccountInput; transfer: LiquidSignedTransfer }
}

export function createLiquidKeyedSend({
  chainGroup: { accountRuntime },
  onLocked,
}: {
  chainGroup: Pick<LiquidChainGroup, 'accountRuntime'>
  /** The session's lock (and reset) announcement. */
  onLocked: (listener: () => void) => () => void
}): LiquidKeyedSend {
  // Sends by scope and idempotency key: in flight or succeeded (`sending`), and the transaction
  // they signed, kept after a broadcast that may have reached the network.
  const sends = new Map<string, KeyedSend>()

  onLocked(() => sends.clear())

  return async ({ account, scope, transfer }) => {
    if (!transfer.idempotencyKey) throw new Error('Missing idempotency key')

    const key = JSON.stringify([scope, transfer.idempotencyKey])
    const known = sends.get(key)

    if (known?.sending) return known.sending

    const signed = known?.signed
    const send: KeyedSend = { signed }

    send.sending = signed
      ? accountRuntime.rebroadcastTransfer(signed.input, signed.transfer.hex)
      : account().then(input =>
          accountRuntime.sendTransfer(input, transfer, signedTransfer => {
            send.signed = { input, transfer: signedTransfer }
          }),
        )
    sends.set(key, send)
    send.sending.catch(error => {
      // A lock since may have let another send take the key: only this send's entry changes.
      if (sends.get(key) !== send) return

      // It may have been broadcast: a retry sends the same transaction, never a second one.
      if (send.signed && !(error instanceof TransactionRefusedError)) send.sending = undefined
      // It was not: the same key may send anew.
      else sends.delete(key)
    })

    return send.sending
  }
}

/** The scope of `LiquidWallet.sendTransfer`'s keys: the selected account, whichever it is. */
const SELECTED_ACCOUNT_SCOPE = 'selected'

export type LiquidWalletDependencies = {
  accounts: LiquidAccounts
  chainGroup: LiquidChainGroup
  keyedSend: LiquidKeyedSend
  labels: TransactionLabels
  sentTransactions: SentTransactions
}

export function createLiquidWallet({
  accounts,
  chainGroup: { accountRuntime },
  keyedSend,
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

    parseAddress: async value => accountRuntime.parseAddress(await selectedInput(), value),

    sendTransfer: async transfer =>
      keyedSend({ account: selectedInput, scope: SELECTED_ACCOUNT_SCOPE, transfer }),
  }
}
