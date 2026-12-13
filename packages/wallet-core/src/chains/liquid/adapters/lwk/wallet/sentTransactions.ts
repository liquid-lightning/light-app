import type { Clock, Http, Logger } from '../../../../../ports'
import { fetchWithTimeout } from '../../../../../shared/fetchWithTimeout'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcResourceUnavailableError,
} from '../../../../../wallet-rpc/errors'
import type { LiquidWalletAccount } from '../../../application/backends/LiquidWalletBackend'
import type { SignedHold, TransactionNote } from '../../../application/signedHold'
import type { LiquidChainBackend, LiquidChainRecord } from '../../../chains/LiquidChainRecord'
import { getLwkImplementation } from './getLwkImplementation'

// Long past an indexer's lag; a transaction never broadcast or dropped stops hiding its coins after this.
const HELD_MS = 10 * 60_000

const SPENT_REASONS = ['bad-txns-inputs-missingorspent', 'missing-inputs', 'txn-mempool-conflict']

// What Elements answers for a transaction it already has: in its mempool, or mined.
const KNOWN_REASONS = [
  'txn-already-in-mempool',
  'txn-already-known',
  'Transaction already in block chain',
  'Transaction outputs already in utxo set',
]

export type HeldTransaction = SignedHold & { at: number; txid: string }

type Sent = {
  accountGroupId?: string
  at: number
  chainId: string
  descriptor: string
  hex: string
  signed?: SignedHold
  txid: string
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

/** Records which dapp and action a transaction was made for (the app's transaction labels). */
export type RecordTransactionLabel = (txid: string, note: TransactionNote) => Promise<void>

export type SentTransactionsDependencies = {
  clock: Clock
  http: Http
  logger: Logger
  recordLabel: RecordTransactionLabel
}

/**
 * Transactions the wallet broadcast or signed, held over each later scan until the backend
 * indexes them, so their coins are not offered again meanwhile. One instance per wallet core.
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
    account: LiquidWalletAccount,
    hex: string,
    note?: TransactionNote,
  ): Promise<string> {
    let txid: string

    try {
      txid = await send(account, hex)
    } catch (error) {
      txid = getLwkImplementation(account).lwk.Transaction.fromString(hex).txid().toString()

      // A refusal may be of a copy sent before, already mined: the backend knowing it settles it.
      if (!(await this.#isKnown(account.chain.settings.backend, txid))) {
        if (!(error instanceof TransactionRefusedError)) this.#hold(account, hex, txid)

        throw error
      }
    }

    this.#hold(account, hex, txid)

    if (note !== undefined) await this.#label(txid, note)

    return txid
  }

  async remember(account: LiquidWalletAccount, hex: string, signed: SignedHold): Promise<void> {
    const txid = getLwkImplementation(account).lwk.Transaction.fromString(hex).txid().toString()

    this.#hold(account, hex, txid, signed)
    await this.#label(txid, signed)
  }

  async applyTo(account: LiquidWalletAccount): Promise<void> {
    const ours = this.#live().filter(({ descriptor }) => descriptor === account.descriptor)

    if (ours.length === 0) return

    const { lwk, wollet } = getLwkImplementation(account)
    const scanned = new Set(wollet.transactions().map(transaction => transaction.txid().toString()))

    this.#forget(ours.filter(({ txid }) => scanned.has(txid)))

    for (const { hex, txid } of ours) {
      if (!scanned.has(txid)) wollet.applyTransaction(lwk.Transaction.fromString(hex))
    }
  }

  async signedFor(chain: LiquidChainRecord, accountGroupId: string): Promise<HeldTransaction[]> {
    const held = this.#live().filter(
      sent =>
        sent.signed !== undefined &&
        sent.chainId === chain.id &&
        sent.accountGroupId === accountGroupId,
    )
    const landed = await Promise.all(
      held.map(({ txid }) => this.#isKnown(chain.settings.backend, txid)),
    )

    this.#forget(held.filter((_, at) => landed[at]))

    return held
      .filter((_, at) => !landed[at])
      .map(({ at, signed, txid }) => ({ ...signed!, at, txid }))
  }

  release(txid: string): void {
    this.#sent = this.#sent.filter(sent => sent.txid !== txid || sent.signed === undefined)
  }

  #hold(account: LiquidWalletAccount, hex: string, txid: string, signed?: SignedHold): void {
    const held = this.#sent.find(
      sent => sent.txid === txid && sent.descriptor === account.descriptor,
    )

    // Sent again: the hold restarts, still for whoever it was signed for.
    if (held !== undefined) {
      held.at = this.#deps.clock.now()

      return
    }

    this.#sent.push({
      ...(account.accountGroupId === undefined ? {} : { accountGroupId: account.accountGroupId }),
      at: this.#deps.clock.now(),
      chainId: account.chainId,
      descriptor: account.descriptor,
      hex,
      ...(signed === undefined ? {} : { signed }),
      txid,
    })
  }

  async #label(txid: string, note: TransactionNote): Promise<void> {
    try {
      await this.#deps.recordLabel(txid, note)
    } catch (error) {
      this.#deps.logger.warn('[liquid] Could not record which dapp made a transaction', { error })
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

  async #isKnown(backend: LiquidChainBackend, txid: string): Promise<boolean> {
    const url = `${backend.url.replace(/\/+$/, '')}/tx/${txid}`
    const init: RequestInit = {
      headers: Object.fromEntries(
        (backend.headers ?? []).filter(({ name }) => name).map(({ name, value }) => [name, value]),
      ),
    }
    const { fetch } = this.#deps.http

    try {
      const response =
        backend.timeout === undefined
          ? await fetch(url, init)
          : await fetchWithTimeout(fetch, url, backend.timeout * 1000, init)

      return response.ok
    } catch {
      return false
    }
  }
}

async function send(account: LiquidWalletAccount, hex: string): Promise<string> {
  const { blockchainClient, lwk } = getLwkImplementation(account)
  const transaction = lwk.Transaction.fromString(hex)

  try {
    return (await blockchainClient.broadcast(transaction)).toString()
  } catch (error) {
    // A timeout or a server error leaves open whether the node got the transaction.
    if (!lwk.LwkError.EsploraHttp.instanceOf(error)) throw error

    const { body, status } = error.inner

    if (status >= 500 || status === 408) throw error

    if (KNOWN_REASONS.some(known => body?.includes(known))) return transaction.txid().toString()

    throw new TransactionRefusedError(reasonOf(body ?? '') || `the backend answered ${status}`)
  }
}

function reasonOf(answer: string): string {
  let reason = answer.replace(/^sendrawtransaction RPC error[^:]*:\s*/, '')

  try {
    const { message } = JSON.parse(reason) as { message?: unknown }

    if (typeof message === 'string') reason = message
  } catch {
    // A reason that is not JSON is the node's plain-text message.
  }

  return SPENT_REASONS.some(spent => reason.includes(spent))
    ? `a coin it spends is already spent (${reason}). Send the request again.`
    : reason
}
