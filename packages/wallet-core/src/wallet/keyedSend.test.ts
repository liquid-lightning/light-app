import { describe, expect, test } from 'bun:test'

import { rejectionOf } from '../testing/rejection'
import { createKeyedSend } from './keyedSend'
import { TransactionRefusedError } from './sentTransactions'
import type { SignedTransfer } from './types'

const SCOPE = JSON.stringify(['account-group:1', 'bip122:chain'])
const KEY = 'send-1'
const SIGNED: SignedTransfer = { hex: 'signed-hex', txid: 'tx-1' }

/** A keyed send whose sends and rebroadcasts are recorded and settle when the test says so. */
function setup() {
  const lockedListeners = new Set<() => void>()
  const pending: {
    onSigned?: (signed: SignedTransfer) => void
    reject: (error: Error) => void
    resolve: (sent: { txid: string }) => void
  }[] = []
  const calls: string[] = []

  // The package's TypeScript lib has no `Promise.withResolvers`.
  const settling = (onSigned?: (signed: SignedTransfer) => void) =>
    new Promise<{ txid: string }>((resolve, reject) => {
      pending.push({ onSigned, reject, resolve })
    })
  const keyedSend = createKeyedSend({
    onLocked: listener => {
      lockedListeners.add(listener)

      return () => lockedListeners.delete(listener)
    },
  })
  const send = ({ idempotencyKey = KEY, scope = SCOPE } = {}) =>
    keyedSend({
      idempotencyKey,
      rebroadcast: signed => {
        calls.push(`rebroadcast ${signed.hex}`)

        return settling()
      },
      scope,
      send: onSigned => {
        calls.push('send')

        return settling(onSigned)
      },
    })

  /**
   * Settles the oldest unsettled call once it reached the family; a send given `signed` signed
   * that transaction before its outcome.
   */
  async function settle(outcome: { txid: string } | Error, signed?: SignedTransfer) {
    while (pending.length === 0) await Promise.resolve()

    const next = pending.shift()!

    if (signed) next.onSigned!(signed)

    if (outcome instanceof Error) next.reject(outcome)
    else next.resolve(outcome)
  }

  return {
    calls: () => calls,
    lock: () => {
      for (const listener of lockedListeners) listener()
    },
    send,
    sends: () => calls.filter(call => call === 'send').length,
    settle,
  }
}

describe('a transfer sent with an idempotency key', () => {
  test('concurrent sends with one key send once and share the txid', async () => {
    const { send, sends, settle } = setup()

    const both = Promise.all([send(), send()])

    await settle({ txid: 'tx-1' })

    expect(await both).toEqual([{ txid: 'tx-1' }, { txid: 'tx-1' }])
    expect(sends()).toBe(1)
  })

  test('repeating a sent key returns its txid without sending again', async () => {
    const { send, sends, settle } = setup()
    const first = send()

    await settle({ txid: 'tx-1' })
    await first

    expect(await send()).toEqual({ txid: 'tx-1' })
    expect(sends()).toBe(1)
  })

  test('another key sends again', async () => {
    const { send, sends, settle } = setup()
    const first = send()

    await settle({ txid: 'tx-1' })
    await first

    const second = send({ idempotencyKey: 'send-2' })

    await settle({ txid: 'tx-2' })

    expect(await second).toEqual({ txid: 'tx-2' })
    expect(sends()).toBe(2)
  })

  test('a key failing before its transaction was signed may send again', async () => {
    const { send, sends, settle } = setup()
    const failed = send()

    await settle(new Error('broadcast failed'))

    expect(await rejectionOf(failed)).toMatchObject({ message: 'broadcast failed' })

    const retry = send()

    await settle({ txid: 'tx-1' })

    expect(await retry).toEqual({ txid: 'tx-1' })
    expect(sends()).toBe(2)
  })

  test('a lock (or reset) forgets sent keys', async () => {
    const { lock, send, sends, settle } = setup()
    const first = send()

    await settle({ txid: 'tx-1' })
    await first
    lock()

    const after = send()

    await settle({ txid: 'tx-2' })

    expect(await after).toEqual({ txid: 'tx-2' })
    expect(sends()).toBe(2)
  })

  test('a send failing after a lock does not forget the key a later send took', async () => {
    const { lock, send, sends, settle } = setup()
    const before = send()

    lock()

    const after = send()

    await settle(new Error('locked'))
    await rejectionOf(before)
    await settle({ txid: 'tx-2' })

    expect(await after).toEqual({ txid: 'tx-2' })
    expect(await send()).toEqual({ txid: 'tx-2' })
    expect(sends()).toBe(2)
  })

  test('a broadcast that may have reached the network is retried with the same transaction', async () => {
    const { calls, send, settle } = setup()
    const failed = send()

    await settle(new Error('connection reset'), SIGNED)
    await rejectionOf(failed)

    const retry = send()

    await settle(new Error('timed out'))
    await rejectionOf(retry)

    const again = send()

    await settle({ txid: 'tx-1' })

    expect(await again).toEqual({ txid: 'tx-1' })
    expect(await send()).toEqual({ txid: 'tx-1' })
    expect(calls()).toEqual(['send', 'rebroadcast signed-hex', 'rebroadcast signed-hex'])
  })

  test('a refused broadcast forgets the key, so a retry sends anew', async () => {
    const { calls, send, settle } = setup()
    const failed = send()

    await settle(new Error('connection reset'), SIGNED)
    await rejectionOf(failed)

    const refused = send()

    await settle(new TransactionRefusedError('a coin it spends is already spent'))
    await rejectionOf(refused)

    const retry = send()

    await settle({ txid: 'tx-2' }, { hex: 'other-hex', txid: 'tx-2' })

    expect(await retry).toEqual({ txid: 'tx-2' })
    expect(calls()).toEqual(['send', 'rebroadcast signed-hex', 'send'])
  })

  test('a lock forgets a transaction kept for a retry', async () => {
    const { lock, send, sends, settle } = setup()
    const failed = send()

    await settle(new Error('connection reset'), SIGNED)
    await rejectionOf(failed)
    lock()

    const after = send()

    await settle({ txid: 'tx-2' })

    expect(await after).toEqual({ txid: 'tx-2' })
    expect(sends()).toBe(2)
  })

  test('an empty key is refused without sending', async () => {
    const { send, sends } = setup()

    expect(await rejectionOf(send({ idempotencyKey: '' }))).toMatchObject({
      message: 'Missing idempotency key',
    })
    expect(sends()).toBe(0)
  })

  test('one key in another scope is another send', async () => {
    const { send, sends, settle } = setup()
    const first = send()

    await settle({ txid: 'tx-1' })
    await first

    const scoped = send({ scope: 'other' })

    await settle({ txid: 'tx-2' })

    expect(await scoped).toEqual({ txid: 'tx-2' })
    expect(sends()).toBe(2)
  })
})
