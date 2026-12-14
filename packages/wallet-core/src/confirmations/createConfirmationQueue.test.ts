import { expect, test } from 'bun:test'

import { rejectionOf } from '../testing/rejection'
import type { ConfirmationRequest } from '../wallet-rpc/confirmation'
import {
  type ConfirmationQueue,
  type ConfirmationTimer,
  createConfirmationQueue,
} from './createConfirmationQueue'

const TIMEOUT_MS = 120_000

/** Timers the test moves by hand. */
function manualTimer() {
  const pending = new Set<{ at: number; callback: () => void }>()
  let now = 0
  const timer: ConfirmationTimer = (callback, ms) => {
    const entry = { at: now + ms, callback }

    pending.add(entry)

    return () => {
      pending.delete(entry)
    }
  }

  return {
    advance(ms: number) {
      now += ms

      for (const entry of [...pending]) {
        if (entry.at <= now) {
          pending.delete(entry)
          entry.callback()
        }
      }
    },
    timer,
  }
}

function fakeSession() {
  const locked = new Set<() => void>()
  const unlocked = new Set<() => void>()
  const session = {
    activity: 0,
    isUnlocked: true,
    onLocked: (listener: () => void) => {
      locked.add(listener)

      return () => locked.delete(listener)
    },
    onUnlocked: (listener: () => void) => {
      unlocked.add(listener)

      return () => unlocked.delete(listener)
    },
    touchActivity: () => {
      session.activity++
    },
  }

  return {
    lock: () => {
      session.isUnlocked = false
      for (const listener of [...locked]) listener()
    },
    session,
    unlock: () => {
      session.isUnlocked = true
      for (const listener of [...unlocked]) listener()
    },
  }
}

function setup() {
  const clock = manualTimer()
  const wallet = fakeSession()
  let ids = 0
  const queue = createConfirmationQueue({
    crypto: { randomUUID: () => `id-${++ids}` as ReturnType<Crypto['randomUUID']> },
    isUnlocked: () => wallet.session.isUnlocked,
    session: wallet.session,
    timer: clock.timer,
    timeoutMs: TIMEOUT_MS,
  })

  return { clock, queue, wallet }
}

/** Lets the queue's promise chains settle: one macrotask runs after every pending microtask. */
const flush = () => new Promise(resolve => setTimeout(resolve, 0))

const request = (title: string): ConfirmationRequest => ({
  requester: { origin: 'https://a.example', verification: 'verified' },
  title,
})

function activeId(queue: ConfirmationQueue): string {
  const active = queue.confirmations.getActive()

  if (!active) throw new Error('Nothing is on screen.')

  return active.id
}

test('one entry is shown at a time, in order, and an answer reaches only the entry on screen', async () => {
  const { queue, wallet } = setup()
  const first = queue.confirm(request('First'))
  const second = queue.confirm(request('Second'))

  await flush()

  expect(queue.confirmations.getActive()).toMatchObject({
    request: { title: 'First' },
    stage: 'review',
  })

  const firstId = activeId(queue)

  queue.confirmations.respond('someone-else', { approved: true })
  queue.confirmations.dismiss('someone-else')
  expect(queue.confirmations.getActive()?.id).toBe(firstId)

  queue.confirmations.respond(firstId, { approved: true, result: 42 })

  expect(await first).toEqual({ approved: true, result: 42 })
  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({
    request: { title: 'Second' },
    stage: 'review',
  })

  queue.confirmations.dismiss(activeId(queue))

  expect(await second).toEqual({ approved: false })
  await flush()
  expect(queue.confirmations.getActive()).toBeNull()
  expect(wallet.session.activity).toBe(2)
})

test('the active object stays the same until something changes, and subscribers hear each change', async () => {
  const { queue } = setup()
  let changes = 0
  const unsubscribe = queue.confirmations.subscribe(() => changes++)

  void queue.confirm(request('First'))
  await flush()

  const shown = queue.confirmations.getActive()

  expect(queue.confirmations.getActive()).toBe(shown)
  expect(changes).toBeGreaterThan(0)

  unsubscribe()
  queue.confirmations.dismiss(activeId(queue))
  const before = changes

  await flush()
  expect(changes).toBe(before)
})

test('an entry left unanswered for the timeout is rejected and the next one is shown', async () => {
  const { clock, queue } = setup()
  const first = queue.confirm(request('First'))
  const second = queue.confirm(request('Second'))

  await flush()
  clock.advance(TIMEOUT_MS - 1)
  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({ request: { title: 'First' } })

  clock.advance(1)

  expect(await first).toEqual({ approved: false })
  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({
    request: { title: 'Second' },
    stage: 'review',
  })

  queue.confirmations.respond(activeId(queue), { approved: true })
  expect(await second).toEqual({ approved: true })
})

test('a request still being prepared shows its requester, and its timeout runs meanwhile', async () => {
  const { clock, queue } = setup()
  const stuck = queue.confirm(new Promise<ConfirmationRequest>(() => {}), undefined, {
    origin: 'https://a.example',
    verification: 'verified',
  })

  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({
    requester: { origin: 'https://a.example', verification: 'verified' },
    stage: 'preparing',
  })

  clock.advance(TIMEOUT_MS)

  expect(await stuck).toEqual({ approved: false })
})

test('a request that fails to prepare rejects its caller and shows the error until dismissed', async () => {
  const { queue } = setup()
  const failing = queue.confirm(Promise.reject(new Error('No such asset.')))
  const rejection = rejectionOf(failing)

  await flush()

  expect(await rejection).toMatchObject({ message: 'No such asset.' })
  expect(queue.confirmations.getActive()).toMatchObject({
    outcome: { error: 'No such asset.' },
    stage: 'outcome',
  })

  queue.confirmations.dismiss(activeId(queue))
  await flush()
  expect(queue.confirmations.getActive()).toBeNull()
})

test('an approved entry with a completion shows it running, then its receipt until dismissed', async () => {
  const { queue } = setup()
  let finish: (txid: string) => void = () => {}
  const receipt = { assets: {}, changes: [], fee: '1 sats', network: 'Liquid' }
  const decision = queue.confirm(request('Send'), async () => {
    const txid = await new Promise<string>(resolve => {
      finish = resolve
    })

    return { ...receipt, txid }
  })
  const next = queue.confirm(request('Next'))

  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({
    request: { completes: true },
    stage: 'review',
  })

  const id = activeId(queue)

  queue.confirmations.respond(id, { approved: true })
  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({ id, stage: 'completing' })

  queue.confirmations.dismiss(id)
  finish('abc')

  expect(await decision).toEqual({ approved: true })
  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({
    id,
    outcome: { receipt: { ...receipt, txid: 'abc' } },
    stage: 'outcome',
  })

  queue.confirmations.dismiss(id)
  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({
    request: { title: 'Next' },
    stage: 'review',
  })

  queue.confirmations.dismiss(activeId(queue))
  await next
})

test('a failing completion rejects its caller and shows the error', async () => {
  const { queue } = setup()
  const decision = queue.confirm(request('Send'), async () => {
    throw new Error('Broadcast failed.')
  })

  await flush()
  queue.confirmations.respond(activeId(queue), { approved: true })

  expect(await rejectionOf(decision)).toMatchObject({ message: 'Broadcast failed.' })
  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({
    outcome: { error: 'Broadcast failed.' },
    stage: 'outcome',
  })
})

test('locking rejects the entry on screen and every queued one', async () => {
  const { queue, wallet } = setup()
  const decisions = [
    queue.confirm(request('First')),
    queue.confirm(request('Second')),
    queue.confirm(new Promise<ConfirmationRequest>(() => {})),
  ]

  await flush()
  wallet.lock()

  expect(await Promise.all(decisions)).toEqual([
    { approved: false },
    { approved: false },
    { approved: false },
  ])
  await flush()
  expect(queue.confirmations.getActive()).toBeNull()
})

test('a request made while locked is rejected at once and never shown', async () => {
  const { queue, wallet } = setup()
  let changes = 0

  queue.confirmations.subscribe(() => changes++)
  wallet.lock()

  expect(await queue.confirm(request('Locked'))).toEqual({ approved: false })
  await flush()
  expect(queue.confirmations.getActive()).toBeNull()
  expect(changes).toBe(0)
})

test('locking closes an outcome on screen, and after the unlock the next request is shown', async () => {
  const { queue, wallet } = setup()
  const failing = rejectionOf(
    queue.confirm(request('Send'), async () => {
      throw new Error('Broadcast failed.')
    }),
  )

  await flush()
  queue.confirmations.respond(activeId(queue), { approved: true })
  await failing
  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({ stage: 'outcome' })

  wallet.lock()
  await flush()
  expect(queue.confirmations.getActive()).toBeNull()

  wallet.unlock()
  const next = queue.confirm(request('Next'))

  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({
    request: { title: 'Next' },
    stage: 'review',
  })

  queue.confirmations.respond(activeId(queue), { approved: true })
  expect(await next).toEqual({ approved: true })
})

test('locking while a completion runs still shows its outcome once it settles', async () => {
  const { queue, wallet } = setup()
  let finish: (txid: string) => void = () => {}
  const receipt = { assets: {}, changes: [], fee: '1 sats', network: 'Liquid' }
  const decision = queue.confirm(request('Send'), async () => ({
    ...receipt,
    txid: await new Promise<string>(resolve => {
      finish = resolve
    }),
  }))
  const queued = queue.confirm(request('Queued'))

  await flush()

  const id = activeId(queue)

  queue.confirmations.respond(id, { approved: true })
  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({ id, stage: 'completing' })

  wallet.lock()

  expect(await queued).toEqual({ approved: false })
  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({ id, stage: 'completing' })

  finish('abc')

  expect(await decision).toEqual({ approved: true })
  await flush()
  expect(queue.confirmations.getActive()).toMatchObject({
    id,
    outcome: { receipt: { ...receipt, txid: 'abc' } },
    stage: 'outcome',
  })

  wallet.unlock()
  queue.confirmations.dismiss(id)
  await flush()
  expect(queue.confirmations.getActive()).toBeNull()
})

test('waiting for an unlock resolves on the unlock, at once when unlocked', async () => {
  const { queue, wallet } = setup()

  await queue.waitForUnlock()

  wallet.lock()

  let resolved = false
  const waiting = queue.waitForUnlock().then(() => {
    resolved = true
  })

  await flush()
  expect(resolved).toBe(false)

  wallet.unlock()
  await waiting
  expect(resolved).toBe(true)
})

test('waiting for an unlock fails with 4900 after the timeout', async () => {
  const { clock, queue, wallet } = setup()

  wallet.lock()

  const waiting = rejectionOf(queue.waitForUnlock())

  clock.advance(TIMEOUT_MS)

  expect(await waiting).toMatchObject({ code: 4900 })
})
