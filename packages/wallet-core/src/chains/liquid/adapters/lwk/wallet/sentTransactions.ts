import type { AccountGroupId } from '../../../../../accounts/account-registry/model/identifiers'
import type { Clock, Http, Logger } from '../../../../../ports'
import {
  BITCOIN_CORE_REJECT_REASONS,
  type RecordTransactionLabel,
  SentTransactions,
  type SentTransactionsWallet,
  type SignedHold,
} from '../../../../../wallet/sentTransactions'
import type { HeldTransaction, TransactionNote } from '../../../../../wallet/types'
import type { LiquidWalletAccount } from '../../../application/backends/LiquidWalletBackend'
import type { LiquidChainBackend, LiquidChainRecord } from '../../../chains/LiquidChainRecord'
import { fetchLiquidBackend } from '../../esplora/fetchLiquidBackend'
import { getLwkImplementation } from './getLwkImplementation'

/** The Liquid wallets' sent and held transactions (`SentTransactions`), reached through LWK. */
export type LiquidSentTransactions = {
  /** See `SentTransactions.broadcast`. */
  broadcast: (account: LiquidWalletAccount, hex: string, note?: TransactionNote) => Promise<string>
  remember: (account: LiquidWalletAccount, hex: string, signed: SignedHold) => Promise<void>
  /** Applies the account's held transactions a scan does not show yet to its wallet. */
  applyTo: (account: LiquidWalletAccount) => void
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
  recordLabel: RecordTransactionLabel
}

export function createLiquidSentTransactions({
  clock,
  http,
  logger,
  recordLabel,
}: LiquidSentTransactionsDependencies): LiquidSentTransactions {
  const sent = new SentTransactions({
    clock,
    logger,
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
    applyTo(account) {
      const { lwk, wollet } = getLwkImplementation(account)
      const scanned = new Set(
        wollet.transactions().map(transaction => transaction.txid().toString()),
      )

      for (const hex of sent.unscanned(account.descriptor, txid => scanned.has(txid))) {
        wollet.applyTransaction(lwk.Transaction.fromString(hex))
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
