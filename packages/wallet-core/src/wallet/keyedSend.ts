import { TransactionRefusedError } from './sentTransactions'
import type { SendTransferResult, SignedTransfer } from './types'

/**
 * Sends once per idempotency key within `scope`: the same key in two scopes names two sends. A
 * key in flight joins that send and a key already sent returns its txid without sending again.
 * Once signed, the key is bound to that transaction: if its broadcast fails without a refusal
 * (`TransactionRefusedError`), a retry with the key broadcasts the same transaction again
 * (`rebroadcast`). A send failing before it was signed, or refused, forgets its key, so a retry
 * with it sends anew. A lock or reset forgets every key of every scope.
 */
export type KeyedSend = (input: {
  scope: string
  idempotencyKey: string
  /** Builds, signs (handing the signed transaction to `onSigned`) and broadcasts. */
  send: (onSigned: (signed: SignedTransfer) => void) => Promise<SendTransferResult>
  /** Broadcasts a transaction `send` signed, again. */
  rebroadcast: (signed: SignedTransfer) => Promise<SendTransferResult>
}) => Promise<SendTransferResult>

type KeyedSendEntry = {
  sending?: Promise<SendTransferResult>
  /** Broadcasts again the transaction the key's send signed. */
  retry?: () => Promise<SendTransferResult>
}

export function createKeyedSend({
  onLocked,
}: {
  /** The session's lock (and reset) announcement. */
  onLocked: (listener: () => void) => () => void
}): KeyedSend {
  // Sends by scope and idempotency key: in flight or succeeded (`sending`), and the transaction
  // they signed, kept after a broadcast that may have reached the network.
  const sends = new Map<string, KeyedSendEntry>()

  onLocked(() => sends.clear())

  return async ({ idempotencyKey, rebroadcast, scope, send }) => {
    if (!idempotencyKey) throw new Error('Missing idempotency key')

    const key = JSON.stringify([scope, idempotencyKey])
    const known = sends.get(key)

    if (known?.sending) return known.sending

    const entry: KeyedSendEntry = { retry: known?.retry }

    entry.sending = entry.retry
      ? entry.retry()
      : send(signed => {
          entry.retry = () => rebroadcast(signed)
        })
    sends.set(key, entry)
    entry.sending.catch(error => {
      // A lock since may have let another send take the key: only this send's entry changes.
      if (sends.get(key) !== entry) return

      // It may have been broadcast: a retry sends the same transaction, never a second one.
      if (entry.retry && !(error instanceof TransactionRefusedError)) entry.sending = undefined
      // It was not: the same key may send anew.
      else sends.delete(key)
    })

    return entry.sending
  }
}
