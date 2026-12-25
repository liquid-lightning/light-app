import type { WolletLike } from '@repo/wallet-native'

import type { AccountGroupId } from '../../../../../accounts/account-registry/model/identifiers'
import type { Clock, Http, Logger, WalletNative } from '../../../../../ports'
import {
  BITCOIN_CORE_REJECT_REASONS,
  type RecordTransactionLabel,
  SentTransactions,
  type SentTransactionsWallet,
  type SignedHold,
} from '../../../../../wallet/sentTransactions'
import type { HeldTransaction, TransactionNote, WalletScope } from '../../../../../wallet/types'
import type { LiquidWalletAccount } from '../../../application/backends/LiquidWalletBackend'
import type { LiquidChainBackend, LiquidChainRecord } from '../../../chains/LiquidChainRecord'
import { fetchLiquidBackend } from '../../esplora/fetchLiquidBackend'
import { getLwkImplementation } from './getLwkImplementation'

/** An LWK wallet of an account's descriptor. */
export type LiquidScannedWallet = {
  descriptor: string
  lwk: Pick<WalletNative, 'Transaction'>
  wollet: WolletLike
}

/** The Liquid wallets' sent and held transactions (`SentTransactions`), reached through LWK. */
export type LiquidSentTransactions = {
  /** See `SentTransactions.broadcast`. */
  broadcast: (account: LiquidWalletAccount, hex: string, note?: TransactionNote) => Promise<string>
  remember: (account: LiquidWalletAccount, hex: string, signed: SignedHold) => Promise<void>
  /**
   * Applies the held transactions a scan does not show yet to the wallet. `applied`: the ones the
   * wallet lists only because they were applied since its last update, which the backend has still
   * to show; this adds to it.
   */
  applyTo: (wallet: LiquidScannedWallet, applied?: Set<string>) => void
  signedFor: (
    chain: LiquidChainRecord,
    accountGroupId: AccountGroupId,
  ) => Promise<HeldTransaction[]>
  release: (txid: string) => void
}

export type LiquidSentTransactionsDependencies = {
  clock: Clock
  http: Http
  logger: Logger
  /** See `SentTransactionsDependencies.outdateBalance`. */
  outdateBalance: (scope: WalletScope) => void
  recordLabel: RecordTransactionLabel
}

export function createLiquidSentTransactions({
  clock,
  http,
  logger,
  outdateBalance,
  recordLabel,
}: LiquidSentTransactionsDependencies): LiquidSentTransactions {
  const sent = new SentTransactions({
    clock,
    logger,
    outdateBalance,
    recordLabel,
    rejectReasons: BITCOIN_CORE_REJECT_REASONS,
  })

  const isKnown = async (backend: LiquidChainBackend, txid: string): Promise<boolean> => {
    try {
      return (await fetchLiquidBackend(http, backend, `/tx/${txid}`)).ok
    } catch {
      return false
    }
  }

  const walletOf = (account: LiquidWalletAccount): SentTransactionsWallet => {
    const { blockchainClient, lwk } = getLwkImplementation(account)

    return {
      ...(account.accountGroupId === undefined ? {} : { accountGroupId: account.accountGroupId }),
      answerOf: error => (lwk.LwkError.EsploraHttp.instanceOf(error) ? error.inner : null),
      broadcast: async hex =>
        (await blockchainClient.broadcast(lwk.Transaction.fromString(hex))).toString(),
      chainId: account.chainId,
      isKnown: txid => isKnown(account.chain.settings.backend, txid),
      key: account.descriptor,
      txidOf: hex => lwk.Transaction.fromString(hex).txid().toString(),
    }
  }

  return {
    applyTo({ descriptor, lwk, wollet }, applied = new Set()) {
      const listed = new Set(
        wollet.transactions().map(transaction => transaction.txid().toString()),
      )
      const isScanned = (txid: string) => listed.has(txid) && !applied.has(txid)

      for (const hex of sent.unscanned(descriptor, isScanned)) {
        const transaction = lwk.Transaction.fromString(hex)
        const txid = transaction.txid().toString()

        if (listed.has(txid)) continue

        wollet.applyTransaction(transaction)
        applied.add(txid)
      }
    },
    broadcast: (account, hex, note) => sent.broadcast(walletOf(account), hex, note),
    release: txid => sent.release(txid),
    remember: (account, hex, signed) => sent.remember(walletOf(account), hex, signed),
    signedFor: (chain, accountGroupId) =>
      sent.signedFor({ accountGroupId, chainId: chain.id }, txid =>
        isKnown(chain.settings.backend, txid),
      ),
  }
}
