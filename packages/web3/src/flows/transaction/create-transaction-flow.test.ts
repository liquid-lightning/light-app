import { test } from 'bun:test'
import assert from 'node:assert/strict'

import { delay } from 'es-toolkit'

import { createTransactionFlow } from './create-transaction-flow'
import { TransactionFlowBusyError, TransactionFlowCancelledError } from './errors'

test('submit resolves after every step, waiting for start on manual steps', async () => {
  const flow = createTransactionFlow()
  const ran: string[] = []

  const done = flow.submit([
    { title: 'approve', autoStart: true, run: async () => void ran.push('a') },
    { title: 'deposit', run: async () => void ran.push('b') },
  ])
  await delay(0)

  const snapshot = flow.getSnapshot()
  assert.equal(snapshot.status === 'active' && snapshot.currentStep, 1)
  assert.deepEqual(ran, ['a'])

  flow.start()
  await done
  assert.deepEqual(ran, ['a', 'b'])
  assert.equal(flow.getSnapshot().status, 'idle')
})

test('a failed step stays current until it is retried', async () => {
  const failure = new Error('rejected')
  const stepErrors: unknown[] = []
  const flow = createTransactionFlow({
    onStepError: error => stepErrors.push(error),
  })
  let attempts = 0

  const done = flow.submit([
    {
      title: 'deposit',
      autoStart: true,
      run: async () => {
        attempts++
        if (attempts === 1) throw failure
      },
    },
  ])
  await delay(0)

  const snapshot = flow.getSnapshot()
  assert.equal(snapshot.status === 'active' && snapshot.stepStatus, 'failed')
  assert.equal(snapshot.status === 'active' && snapshot.error, failure)
  assert.deepEqual(stepErrors, [failure])

  flow.start()
  await done
  assert.equal(attempts, 2)
})

test('cancel aborts the running step and keeps the failure as cause', async () => {
  const failure = new Error('rejected')
  const flow = createTransactionFlow()
  let signal: AbortSignal | undefined

  const done = flow.submit([
    {
      title: 'deposit',
      autoStart: true,
      run: async context => {
        signal = context.signal
        throw failure
      },
    },
  ])
  await delay(0)
  flow.cancel()

  await assert.rejects(
    done,
    error => error instanceof TransactionFlowCancelledError && error.cause === failure,
  )
  assert.equal(signal?.aborted, true)
  assert.equal(flow.getSnapshot().status, 'idle')
})

test('submit rejects while another flow is active', async () => {
  const flow = createTransactionFlow()
  const active = flow.submit([{ title: 'deposit', run: async () => {} }])

  await assert.rejects(flow.submit([]), TransactionFlowBusyError)

  flow.cancel()
  await assert.rejects(active, TransactionFlowCancelledError)
})
