import { describe, expect, test } from 'bun:test'

import type { SendTransferInput } from '../../../accounts/types'
import { rejectionOf } from '../../../testing/rejection'
import { TransactionRefusedError } from '../adapters/lwk/wallet/sentTransactions'
import type { LiquidSignedTransfer } from '../application/backends/LiquidWalletBackend'
import type { LiquidChainGroup } from '../contract'
import { createLiquidKeyedSend, createLiquidWallet } from './wallet'

const TRANSFER: SendTransferInput = {
  amount: '5000',
  idempotencyKey: 'send-1',
  recipientAddress: 'tlq1-recipient',
}

const SIGNED: LiquidSignedTransfer = { hex: 'signed-hex', txid: 'tx-1' }

/** A wallet whose sends and rebroadcasts are recorded and settle when the test says so. */
function setup() {
  const lockedListeners = new Set<() => void>()
  const pending: {
    onSigned?: (signed: LiquidSignedTransfer) => void
    reject: (error: Error) => void
    resolve: (sent: { txid: string }) => void
  }[] = []
  const calls: string[] = []

  // The package's TypeScript lib has no `Promise.withResolvers`.
  const settling = (onSigned?: (signed: LiquidSignedTransfer) => void) =>
    new Promise<{ txid: string }>((resolve, reject) => {
      pending.push({ onSigned, reject, resolve })
    })
  const chainGroup = {
    accountRuntime: {
      rebroadcastTransfer: (_input: unknown, hex: string) => {
        calls.push(`rebroadcast ${hex}`)

        return settling()
      },
      sendTransfer: (
        _input: unknown,
        _transfer: unknown,
        onSigned: (signed: LiquidSignedTransfer) => void,
      ) => {
        calls.push('send')

        return settling(onSigned)
      },
    },
  } as unknown as LiquidChainGroup
  const keyedSend = createLiquidKeyedSend({
    chainGroup,
    onLocked: listener => {
      lockedListeners.add(listener)

      return () => lockedListeners.delete(listener)
    },
  })
  const wallet = createLiquidWallet({
    accounts: {
      dappAccountIdsOf: async () => [],
      inputOf: () => null,
      selected: async () => ({ accountGroupId: 'group', chainId: 'chain', input: {} as never }),
    },
    chainGroup,
    keyedSend,
    labels: {} as never,
    sentTransactions: {} as never,
  })

  /**
   * Settles the oldest unsettled call once it reached the runtime; a send given `signed` signed
   * that transaction before its outcome.
   */
  async function settle(outcome: { txid: string } | Error, signed?: LiquidSignedTransfer) {
    while (pending.length === 0) await Promise.resolve()

    const next = pending.shift()!

    if (signed) next.onSigned!(signed)

    if (outcome instanceof Error) next.reject(outcome)
    else next.resolve(outcome)
  }

  return {
    calls: () => calls,
    keyedSend,
    lock: () => {
      for (const listener of lockedListeners) listener()
    },
    sends: () => calls.filter(call => call === 'send').length,
    settle,
    wallet,
  }
}

describe('a transfer sent with an idempotency key', () => {
  test('concurrent sends with one key send once and share the txid', async () => {
    const { sends, settle, wallet } = setup()

    const both = Promise.all([wallet.sendTransfer(TRANSFER), wallet.sendTransfer(TRANSFER)])

    await settle({ txid: 'tx-1' })

    expect(await both).toEqual([{ txid: 'tx-1' }, { txid: 'tx-1' }])
    expect(sends()).toBe(1)
  })

  test('repeating a sent key returns its txid without sending again', async () => {
    const { sends, settle, wallet } = setup()
    const first = wallet.sendTransfer(TRANSFER)

    await settle({ txid: 'tx-1' })
    await first

    expect(await wallet.sendTransfer(TRANSFER)).toEqual({ txid: 'tx-1' })
    expect(sends()).toBe(1)
  })

  test('another key sends again', async () => {
    const { sends, settle, wallet } = setup()
    const first = wallet.sendTransfer(TRANSFER)

    await settle({ txid: 'tx-1' })
    await first

    const second = wallet.sendTransfer({ ...TRANSFER, idempotencyKey: 'send-2' })

    await settle({ txid: 'tx-2' })

    expect(await second).toEqual({ txid: 'tx-2' })
    expect(sends()).toBe(2)
  })

  test('a key failing before its transaction was signed may send again', async () => {
    const { sends, settle, wallet } = setup()
    const failed = wallet.sendTransfer(TRANSFER)

    await settle(new Error('broadcast failed'))

    expect(await rejectionOf(failed)).toMatchObject({ message: 'broadcast failed' })

    const retry = wallet.sendTransfer(TRANSFER)

    await settle({ txid: 'tx-1' })

    expect(await retry).toEqual({ txid: 'tx-1' })
    expect(sends()).toBe(2)
  })

  test('a lock (or reset) forgets sent keys', async () => {
    const { lock, sends, settle, wallet } = setup()
    const first = wallet.sendTransfer(TRANSFER)

    await settle({ txid: 'tx-1' })
    await first
    lock()

    const after = wallet.sendTransfer(TRANSFER)

    await settle({ txid: 'tx-2' })

    expect(await after).toEqual({ txid: 'tx-2' })
    expect(sends()).toBe(2)
  })

  test('a send failing after a lock does not forget the key a later send took', async () => {
    const { lock, sends, settle, wallet } = setup()
    const before = wallet.sendTransfer(TRANSFER)

    lock()

    const after = wallet.sendTransfer(TRANSFER)

    await settle(new Error('locked'))
    await rejectionOf(before)
    await settle({ txid: 'tx-2' })

    expect(await after).toEqual({ txid: 'tx-2' })
    expect(await wallet.sendTransfer(TRANSFER)).toEqual({ txid: 'tx-2' })
    expect(sends()).toBe(2)
  })

  test('a broadcast that may have reached the network is retried with the same transaction', async () => {
    const { calls, settle, wallet } = setup()
    const failed = wallet.sendTransfer(TRANSFER)

    await settle(new Error('connection reset'), SIGNED)
    await rejectionOf(failed)

    const retry = wallet.sendTransfer(TRANSFER)

    await settle(new Error('timed out'))
    await rejectionOf(retry)

    const again = wallet.sendTransfer(TRANSFER)

    await settle({ txid: 'tx-1' })

    expect(await again).toEqual({ txid: 'tx-1' })
    expect(await wallet.sendTransfer(TRANSFER)).toEqual({ txid: 'tx-1' })
    expect(calls()).toEqual(['send', 'rebroadcast signed-hex', 'rebroadcast signed-hex'])
  })

  test('a refused broadcast forgets the key, so a retry sends anew', async () => {
    const { calls, settle, wallet } = setup()
    const failed = wallet.sendTransfer(TRANSFER)

    await settle(new Error('connection reset'), SIGNED)
    await rejectionOf(failed)

    const refused = wallet.sendTransfer(TRANSFER)

    await settle(new TransactionRefusedError('a coin it spends is already spent'))
    await rejectionOf(refused)

    const retry = wallet.sendTransfer(TRANSFER)

    await settle({ txid: 'tx-2' }, { hex: 'other-hex', txid: 'tx-2' })

    expect(await retry).toEqual({ txid: 'tx-2' })
    expect(calls()).toEqual(['send', 'rebroadcast signed-hex', 'send'])
  })

  test('a lock forgets a transaction kept for a retry', async () => {
    const { lock, sends, settle, wallet } = setup()
    const failed = wallet.sendTransfer(TRANSFER)

    await settle(new Error('connection reset'), SIGNED)
    await rejectionOf(failed)
    lock()

    const after = wallet.sendTransfer(TRANSFER)

    await settle({ txid: 'tx-2' })

    expect(await after).toEqual({ txid: 'tx-2' })
    expect(sends()).toBe(2)
  })

  test('an empty key is refused without sending', async () => {
    const { sends, wallet } = setup()

    expect(
      await rejectionOf(wallet.sendTransfer({ ...TRANSFER, idempotencyKey: '' })),
    ).toMatchObject({ message: 'Missing idempotency key' })
    expect(sends()).toBe(0)
  })

  test('one key in another scope is another send', async () => {
    const { keyedSend, sends, settle, wallet } = setup()
    const selected = wallet.sendTransfer(TRANSFER)

    await settle({ txid: 'tx-1' })
    await selected

    const scoped = keyedSend({
      account: async () => ({}) as never,
      scope: 'other',
      transfer: TRANSFER,
    })

    await settle({ txid: 'tx-2' })

    expect(await scoped).toEqual({ txid: 'tx-2' })
    expect(sends()).toBe(2)
  })
})
