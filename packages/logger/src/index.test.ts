import { test } from 'bun:test'
import assert from 'node:assert/strict'

import superjson from 'superjson'

import { createConsoleTransport, createLogging, type LogRecord } from './index'

test('event creates a distinct structured record', () => {
  const records: LogRecord[] = []
  const logging = createLogging({
    now: () => 123,
    scope: { runtime: 'renderer' },
    transports: [
      {
        write(record) {
          records.push(record)
        },
      },
    ],
  })

  logging.logger.child({ module: 'mtls' }).event('mtls_provision', {
    method: 'jwt',
  })

  assert.deepEqual(records, [
    {
      timestamp: 123,
      kind: 'event',
      level: 'info',
      message: 'mtls_provision',
      scope: {
        runtime: 'renderer',
        module: 'mtls',
      },
      context: {
        method: 'jwt',
      },
    },
  ])
})

test('keeps the failure stack and supplied operation origin separate', () => {
  const records: LogRecord[] = []
  const error = new Error('boom')
  const originalStack = error.stack
  const logging = createLogging({
    transports: [
      {
        write(record) {
          records.push(record)
        },
      },
    ],
  })

  logging.logger.error('Operation failed', error, undefined, {
    originStack: 'operation-origin',
  })

  assert.equal(error.stack, originalStack)
  assert.equal(records[0]?.error, error)
  assert.equal(records[0]?.originStack, 'operation-origin')
})

test('lets infrastructure observers suppress automatic origin capture', () => {
  const records: LogRecord[] = []
  const logging = createLogging({
    captureOrigin: true,
    transports: [
      {
        write(record) {
          records.push(record)
        },
      },
    ],
  })

  logging.logger.info('Feature log')
  logging.logger.error('Observed failure', new Error('boom'), undefined, {
    captureOrigin: false,
  })

  assert.ok(records[0]?.originStack)
  assert.equal(records[1]?.originStack, undefined)
})

test('keeps console fields inspectable and serializable', async () => {
  const scope = {
    module: 'broadcast',
    runtime: 'renderer',
    sequence: 1n,
  }
  const context: Record<string, unknown> = {
    request: { action: 'get', resource: '/wallets' },
  }
  context.self = context
  const calls: unknown[][] = []
  const originalError = console.error
  console.error = (...args: unknown[]) => {
    calls.push(args)
  }

  try {
    await createConsoleTransport().write({
      timestamp: 123,
      kind: 'log',
      level: 'error',
      message: 'Broadcast request failed',
      scope,
      context,
    })
  } finally {
    console.error = originalError
  }

  // The console transport attaches a superjson `toString` to logged objects.
  type Serializable<T> = T & { toString: () => string }
  const diagnostics = calls[0]?.[1] as {
    context: Serializable<Record<string, unknown>>
    scope: Serializable<Record<string, unknown>>
  }

  // Read before `assert.deepEqual` narrows `scope` to its plain literal type.
  const serializedScope = diagnostics.scope.toString()

  assert.deepEqual(diagnostics.scope, {
    module: 'broadcast',
    runtime: 'renderer',
    sequence: 1n,
  })
  assert.equal(diagnostics.context.self, context)
  assert.deepEqual(superjson.parse(serializedScope), diagnostics.scope)
  const serializedContext = superjson.parse<Record<string, unknown>>(diagnostics.context.toString())
  assert.equal(serializedContext.self, serializedContext)
})
