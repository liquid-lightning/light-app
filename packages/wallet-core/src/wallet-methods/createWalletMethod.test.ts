import { describe, expect, mock, test } from 'bun:test'

import type { Logger } from '@repo/logger'

import { rejectionOf } from '../testing/rejection'
import type { WalletRpcBaseContext } from '../wallet-rpc/types'
import { createWalletMethod, createWalletMethodRuntime } from './createWalletMethod'
import { createWalletMethodRegistry } from './createWalletMethodRegistry'

/** A caller that holds every grant and approves whatever it is asked. */
const granted = {
  authorization: { isGranted: () => true },
  confirm: async () => ({ approved: true }),
} as unknown as WalletRpcBaseContext

function silentLogger(): Logger {
  const logger: Logger = {
    child: () => logger,
    debug: mock(),
    error: mock(),
    event: mock(),
    info: mock(),
    warn: mock(),
  }

  return logger
}

function journaled(steps: string[], spends: boolean, id = 'method') {
  return createWalletMethod<string, WalletRpcBaseContext, string, string>({
    confirmation: () => ({ title: '' }),
    execute: async ({ params }) => {
      await Promise.resolve()
      steps.push(`execute ${params}`)

      return params
    },
    id,
    parse: params => String(params),
    review: ({ params }) => {
      steps.push(`review ${params}`)

      return params
    },
    spends,
  })
}

describe('a spending request', () => {
  test('is reviewed only once the spending request before it is done', async () => {
    const steps: string[] = []
    const method = journaled(steps, true)
    const runtime = createWalletMethodRuntime(silentLogger())

    await Promise.all([method('first', granted, runtime), method('second', granted, runtime)])

    expect(steps).toEqual(['review first', 'execute first', 'review second', 'execute second'])
  })

  test('waits on a request before it that failed', async () => {
    const steps: string[] = []
    const runtime = createWalletMethodRuntime(silentLogger())
    const failing = createWalletMethod<string, WalletRpcBaseContext, string, string>({
      confirmation: () => ({ title: '' }),
      execute: () => {
        throw new Error('refused')
      },
      id: 'failing',
      parse: String,
      review: () => '',
      spends: true,
    })

    const [refusal] = await Promise.all([
      rejectionOf(failing('first', granted, runtime)),
      journaled(steps, true)('second', granted, runtime),
    ])

    expect(refusal).toMatchObject({ message: 'refused' })
    expect(steps).toEqual(['review second', 'execute second'])
  })

  test('waits only for spending requests of its own registry', async () => {
    const steps: string[] = []
    const registry = (id: string) =>
      createWalletMethodRegistry<WalletRpcBaseContext, WalletRpcBaseContext>(
        [journaled(steps, true, id)],
        context => context,
        silentLogger(),
      )
    const one = registry('one')
    const other = registry('other')

    await Promise.all([
      one.dispatch({ method: 'one', params: 'first' }, granted),
      other.dispatch({ method: 'other', params: 'second' }, granted),
    ])

    expect(steps).toEqual(['review first', 'review second', 'execute first', 'execute second'])
  })
})

describe('a request that spends nothing', () => {
  test('does not wait for another', async () => {
    const steps: string[] = []
    const method = journaled(steps, false)
    const runtime = createWalletMethodRuntime(silentLogger())

    await Promise.all([method('first', granted, runtime), method('second', granted, runtime)])

    expect(steps).toEqual(['review first', 'review second', 'execute first', 'execute second'])
  })
})

test('a sent transaction is reported as sent even when its receipt cannot be built', async () => {
  const warn = mock()
  const logger = { ...silentLogger(), warn }
  let shown: unknown
  const sending = createWalletMethod<string, WalletRpcBaseContext, string, { txid: string }>({
    confirmation: () => ({ title: '' }),
    execute: async () => ({ txid: 'ab'.repeat(32) }),
    id: 'send',
    parse: String,
    receipt: () => {
      throw new Error('The portfolio is unreadable.')
    },
    review: () => '',
  })
  const asking = {
    authorization: { isGranted: () => false },
    confirm: async (_request: unknown, complete: (choice: unknown) => Promise<unknown>) => {
      shown = await complete(undefined)

      return { approved: true }
    },
  } as unknown as WalletRpcBaseContext

  expect(await sending('', asking, createWalletMethodRuntime(logger))).toEqual({
    txid: 'ab'.repeat(32),
  })
  expect(shown).toMatchObject({ changes: [], txid: 'ab'.repeat(32) })
  expect(warn).toHaveBeenCalledTimes(1)
})

describe('a grant', () => {
  const method = (read: boolean) =>
    createWalletMethod<string, WalletRpcBaseContext, string, string>({
      confirmation: () => ({ title: 'Allow?' }),
      execute: () => 'done',
      id: 'method',
      parse: String,
      read,
      review: () => '',
    })
  const asking = (asked: string[]) =>
    ({
      authorization: { isGranted: () => true },
      confirm: async () => {
        asked.push('asked')

        return { approved: true }
      },
    }) as unknown as WalletRpcBaseContext

  test('lets a read run without asking', async () => {
    const asked: string[] = []

    expect(await method(true)('', asking(asked), createWalletMethodRuntime(silentLogger()))).toBe(
      'done',
    )
    expect(asked).toEqual([])
  })

  test('never silences a method that is not a read', async () => {
    const asked: string[] = []

    expect(await method(false)('', asking(asked), createWalletMethodRuntime(silentLogger()))).toBe(
      'done',
    )
    expect(asked).toEqual(['asked'])
  })
})
