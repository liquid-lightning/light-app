import type { AccountGroupId } from '../../../../accounts/account-registry/model/identifiers'
import type { Clock, Http, Logger } from '../../../../ports'
import {
  BITCOIN_CORE_REJECT_REASONS,
  type RecordTransactionLabel,
  SentTransactions,
  type SentTransactionsWallet,
  type SignedHold,
} from '../../../../wallet/sentTransactions'
import type {
  HeldTransaction,
  SignedTransfer,
  TransactionNote,
  WalletScope,
} from '../../../../wallet/types'
import type { BitcoinChainRecord } from '../../chains/BitcoinChainRecord'
import { fetchEsplora } from '../esplora/fetchEsplora'
import type { BitcoinAccount } from './BitcoinAccount'
import type { BitcoinNative } from './BitcoinNative'

/** The Bitcoin wallets' sent and held transactions (`SentTransactions`), reached through BDK. */
export type BitcoinSentTransactions = {
  /**
   * See `SentTransactions.broadcast`; once sent, the transaction is in the account's wallet, its
   * coins spent.
   */
  broadcast: (
    account: BitcoinAccount,
    signed: SignedTransfer,
    note?: TransactionNote,
  ) => Promise<string>
  /**
   * Holds a transaction signed for a dapp and handed back unsent: every scan until it is seen,
   * released or the hold lapses applies it to the wallet (`applyTo`), so its coins are not
   * offered again meanwhile.
   */
  remember: (account: BitcoinAccount, signed: SignedTransfer, hold: SignedHold) => Promise<void>
  /** Applies the account's held transactions a scan does not show yet to its wallet. */
  applyTo: (account: BitcoinAccount) => void
  signedFor: (
    chain: BitcoinChainRecord,
    accountGroupId: AccountGroupId,
  ) => Promise<HeldTransaction[]>
  release: (txid: string) => void
}

export type BitcoinSentTransactionsDependencies = {
  clock: Clock
  http: Http
  logger: Logger
  native: Pick<BitcoinNative, 'BitcoinError'>
  /** See `SentTransactionsDependencies.outdateBalance`. */
  outdateBalance: (scope: WalletScope) => void
  recordLabel: RecordTransactionLabel
}

/** The wallet a held transaction counts against: one per account and chain. */
function bitcoinWalletKey(account: Pick<BitcoinAccount, 'chain' | 'descriptors'>): string {
  return `${account.chain.id}:${account.descriptors.external}`
}

export function createBitcoinSentTransactions({
  clock,
  http,
  logger,
  native,
  outdateBalance,
  recordLabel,
}: BitcoinSentTransactionsDependencies): BitcoinSentTransactions {
  const sent = new SentTransactions({
    clock,
    logger,
    outdateBalance,
    recordLabel,
    rejectReasons: BITCOIN_CORE_REJECT_REASONS,
  })

  const isKnown = async (chain: BitcoinChainRecord, txid: string): Promise<boolean> => {
    try {
      return (await fetchEsplora(http, chain.settings.esploraUrl, `/tx/${txid}`)).ok
    } catch {
      // Unreachable: the transaction stays held until the backend tells.
      return false
    }
  }

  const nowSeconds = () => BigInt(Math.floor(clock.now() / 1000))

  /** The account's wallet sending `signed`: every hex it is handed is `signed.hex`. */
  const walletOf = (account: BitcoinAccount, signed: SignedTransfer): SentTransactionsWallet => ({
    accountGroupId: account.accountGroupId,
    answerOf: error =>
      native.BitcoinError.EsploraHttp.instanceOf(error)
        ? { body: error.inner.body, status: error.inner.status }
        : null,
    broadcast: hex => account.client.broadcast(hex),
    chainId: account.chain.id,
    isKnown: txid => isKnown(account.chain, txid),
    key: bitcoinWalletKey(account),
    txidOf: () => signed.txid,
  })

  return {
    applyTo(account) {
      const scanned = new Set(account.wallet.transactions().map(({ txid }) => txid))

      for (const hex of sent.unscanned(bitcoinWalletKey(account), txid => scanned.has(txid))) {
        account.wallet.applyUnconfirmed(hex, nowSeconds())
      }
    },
    async broadcast(account, signed, note) {
      const txid = await sent.broadcast(walletOf(account, signed), signed.hex, note)

      account.wallet.applyUnconfirmed(signed.hex, nowSeconds())

      return txid
    },
    release: txid => sent.release(txid),
    remember: (account, signed, hold) => sent.remember(walletOf(account, signed), signed.hex, hold),
    signedFor: (chain, accountGroupId) =>
      sent.signedFor({ accountGroupId, chainId: chain.id }, txid => isKnown(chain, txid)),
  }
}
