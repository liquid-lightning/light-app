import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainId } from '../chains/ChainRecord'
import type { Clock, Logger } from '../ports'
import { WALLET_RPC_ERROR_REASONS, WalletRpcResourceUnavailableError } from '../wallet-rpc/errors'
import type { AssetChange, HeldTransaction, TransactionNote, WalletScope } from './types'

// Long past an indexer's lag; a transaction never broadcast or dropped stops hiding its coins after this.
const HELD_MS = 10 * 60_000

/** A transaction signed for a dapp: who asked, and the coins it spends. */
export type SignedHold = TransactionNote & { holding: AssetChange[] }

/** What the family's nodes answer, as found in a refusal's text. */
export type BroadcastRejectReasons = {
  /** The node already has the transaction, in its mempool or mined: it counts as sent. */
  known: readonly string[]
  /** A coin the transaction spends is already spent. */
  spent: readonly string[]
}

/**
 * What Bitcoin Core answers when it refuses a transaction it already has, or one spending spent
 * coins; Elements (Liquid) inherits the same answers.
 */
export const BITCOIN_CORE_REJECT_REASONS: BroadcastRejectReasons = {
  known: [
    'txn-already-in-mempool',
    'txn-already-known',
    'Transaction already in block chain',
    'Transaction outputs already in utxo set',
  ],
  spent: ['bad-txns-inputs-missingorspent', 'missing-inputs', 'txn-mempool-conflict'],
}

/** One wallet on one chain, as its family reaches the network. */
export type SentTransactionsWallet = {
  accountGroupId?: AccountGroupId
  chainId: ChainId
  /** The wallet whose scans a held transaction counts against (a descriptor, an xpub). */
  key: string
  /** Hands the signed transaction to the backend and resolves its txid. */
  broadcast: (hex: string) => Promise<string>
  /**
   * The backend's HTTP answer in a failure `broadcast` rejected with; null for any other failure
   * (a timeout, no connection), which leaves open whether the node got the transaction.
   */
  answerOf: (error: unknown) => { body?: string; status: number } | null
  /** Whether the backend has the transaction, in its mempool or mined. */
  isKnown: (txid: string) => Promise<boolean>
  txidOf: (hex: string) => string
}

export class TransactionRefusedError extends WalletRpcResourceUnavailableError {
  /** Why the network refused it, as the node or the wallet put it (not localized). */
  readonly refusal: string

  constructor(reason: string) {
    super(
      `The network refused the transaction: ${reason}`,
      undefined,
      WALLET_RPC_ERROR_REASONS.TRANSACTION_REFUSED,
    )
    this.name = 'TransactionRefusedError'
    this.refusal = reason
  }
}

/** Records which dapp and action a transaction on `chainId` was made for. */
export type RecordTransactionLabel = (
  chainId: ChainId,
  txid: string,
  note: TransactionNote,
) => Promise<void>

export type SentTransactionsDependencies = {
  clock: Clock
  logger: Logger
  /** The account's coins moved, or are held or free again: its balance is to be read again. */
  outdateBalance: (scope: WalletScope) => void
  recordLabel: RecordTransactionLabel
  rejectReasons: BroadcastRejectReasons
}

type Sent = {
  accountGroupId?: AccountGroupId
  at: number
  chainId: ChainId
  hex: string
  signed?: SignedHold
  txid: string
  wallet: string
}

/**
 * Transactions the wallet broadcast or signed, held over each later scan until the backend
 * indexes them, so their coins are not offered again meanwhile. One instance per family.
 */
export class SentTransactions {
  #sent: Sent[] = []
  readonly #deps: SentTransactionsDependencies

  constructor(deps: SentTransactionsDependencies) {
    this.#deps = deps
  }

  /**
   * Sends `hex`, again or for the first time: a transaction the backend already has counts as
   * sent. A `TransactionRefusedError` means it was not sent; on any other failure it may have
   * been, so its coins stay held as if it was.
   */
  async broadcast(
    wallet: SentTransactionsWallet,
    hex: string,
    note?: TransactionNote,
  ): Promise<string> {
    let txid: string

    try {
      txid = await this.#send(wallet, hex)
    } catch (error) {
      txid = wallet.txidOf(hex)

      // A refusal may be of a copy sent before, already mined: the backend knowing it settles it.
      if (!(await wallet.isKnown(txid))) {
        if (!(error instanceof TransactionRefusedError)) this.#hold(wallet, hex, txid)

        throw error
      }
    }

    this.#hold(wallet, hex, txid)

    if (note !== undefined) await this.#label(wallet.chainId, txid, note)

    return txid
  }

  /** Holds a transaction signed for a dapp and handed back unsent. */
  async remember(wallet: SentTransactionsWallet, hex: string, signed: SignedHold): Promise<void> {
    const txid = wallet.txidOf(hex)

    this.#hold(wallet, hex, txid, signed)
    await this.#label(wallet.chainId, txid, signed)
  }

  /**
   * The held transactions of `walletKey` a scan does not show yet, as hexes; the ones `scanned`
   * shows are no longer held.
   */
  unscanned(walletKey: string, scanned: (txid: string) => boolean): string[] {
    const ours = this.#live().filter(({ wallet }) => wallet === walletKey)

    this.#forget(ours.filter(({ txid }) => scanned(txid)))

    return ours.filter(({ txid }) => !scanned(txid)).map(({ hex }) => hex)
  }

  /** The transactions signed for `accountGroupId` on `chainId` the backend does not know yet. */
  async signedFor(
    { accountGroupId, chainId }: { accountGroupId: AccountGroupId; chainId: ChainId },
    isKnown: (txid: string) => Promise<boolean>,
  ): Promise<HeldTransaction[]> {
    const held = this.#live().filter(
      sent =>
        sent.signed !== undefined &&
        sent.chainId === chainId &&
        sent.accountGroupId === accountGroupId,
    )
    const landed = await Promise.all(held.map(({ txid }) => isKnown(txid)))

    this.#forget(held.filter((_, at) => landed[at]))

    return held
      .filter((_, at) => !landed[at])
      .map(({ at, signed, txid }) => ({ ...signed!, at, txid }))
  }

  release(txid: string): void {
    const released = this.#sent.filter(sent => sent.txid === txid && sent.signed !== undefined)

    this.#forget(released)

    for (const sent of released) this.#outdateBalance(sent)
  }

  async #send(wallet: SentTransactionsWallet, hex: string): Promise<string> {
    try {
      return await wallet.broadcast(hex)
    } catch (error) {
      const answer = wallet.answerOf(error)

      // A timeout or a server error leaves open whether the node got the transaction.
      if (!answer || answer.status >= 500 || answer.status === 408) throw error

      const { known, spent } = this.#deps.rejectReasons

      if (known.some(reason => answer.body?.includes(reason))) return wallet.txidOf(hex)

      throw new TransactionRefusedError(
        reasonOf(answer.body ?? '', spent) || `the backend answered ${answer.status}`,
      )
    }
  }

  #hold(wallet: SentTransactionsWallet, hex: string, txid: string, signed?: SignedHold): void {
    const held = this.#sent.find(sent => sent.txid === txid && sent.wallet === wallet.key)

    // Sent again: the hold restarts, still for whoever it was signed for.
    if (held !== undefined) {
      held.at = this.#deps.clock.now()

      return
    }

    this.#sent.push({
      ...(wallet.accountGroupId === undefined ? {} : { accountGroupId: wallet.accountGroupId }),
      at: this.#deps.clock.now(),
      chainId: wallet.chainId,
      hex,
      ...(signed === undefined ? {} : { signed }),
      txid,
      wallet: wallet.key,
    })
    this.#outdateBalance(wallet)
  }

  #outdateBalance({ accountGroupId, chainId }: Pick<Sent, 'accountGroupId' | 'chainId'>): void {
    if (accountGroupId !== undefined) this.#deps.outdateBalance({ accountGroupId, chainId })
  }

  async #label(chainId: ChainId, txid: string, note: TransactionNote): Promise<void> {
    try {
      await this.#deps.recordLabel(chainId, txid, note)
    } catch (error) {
      this.#deps.logger.warn('[wallet] Could not record which dapp made a transaction', { error })
    }
  }

  #live(): Sent[] {
    const now = this.#deps.clock.now()

    this.#sent = this.#sent.filter(({ at }) => now - at < HELD_MS)

    return this.#sent
  }

  #forget(gone: Sent[]): void {
    this.#sent = this.#sent.filter(sent => !gone.includes(sent))
  }
}

function reasonOf(answer: string, spentReasons: readonly string[]): string {
  let reason = answer.replace(/^sendrawtransaction RPC error[^:]*:\s*/, '')

  try {
    const { message } = JSON.parse(reason) as { message?: unknown }

    if (typeof message === 'string') reason = message
  } catch {
    // A reason that is not JSON is the node's plain-text message.
  }

  return spentReasons.some(spent => reason.includes(spent))
    ? `a coin it spends is already spent (${reason}). Send the request again.`
    : reason
}
