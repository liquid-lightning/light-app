import { describe, expect, test } from 'bun:test'

import type { Logger } from '@repo/logger'

import { createManualClock } from '../testing/memoryPorts'
import { createPortfolioSyncEngine } from './createPortfolioSyncEngine'

const DATA = { assets: [] } as never

const silent: Logger = {
  child: () => silent,
  debug() {},
  error() {},
  event() {},
  info() {},
  warn() {},
}

function engineScanning(outcomes: ('fail' | 'ok')[]) {
  const clock = createManualClock()
  let scans = 0
  const engine = createPortfolioSyncEngine(
    async () => ({
      key: 'account',
      scan: async () => {
        const outcome = outcomes[scans] ?? 'ok'

        scans += 1

        if (outcome === 'fail') throw new Error('not listening yet')

        return DATA
      },
    }),
    { clock, logger: silent },
  )

  return { clock, engine, scans: () => scans }
}

describe('a portfolio sync', () => {
  test('that failed is tried again a few seconds later, not a minute later', async () => {
    const { clock, engine, scans } = engineScanning(['fail', 'ok'])

    await engine.refresh()
    expect((await engine.getSnapshot()).error).toBe('not listening yet')

    clock.advance(6_000)
    await engine.getSnapshot()
    await engine.getSnapshot()

    expect(scans()).toBe(2)
    expect((await engine.getSnapshot()).error).toBeNull()
  })

  test('that succeeded waits a minute before the next', async () => {
    const { clock, engine, scans } = engineScanning(['ok'])

    await engine.refresh()
    clock.advance(30_000)
    await engine.getSnapshot()

    expect(scans()).toBe(1)
  })
})
