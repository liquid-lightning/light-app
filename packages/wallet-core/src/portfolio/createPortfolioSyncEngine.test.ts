import { describe, expect, test } from 'bun:test'

import type { Logger } from '@repo/logger'

import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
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
  const engine = createPortfolioSyncEngine({ clock, logger: silent })
  const target = {
    scan: async () => {
      const outcome = outcomes[scans] ?? 'ok'

      scans += 1

      if (outcome === 'fail') throw new Error('not listening yet')

      return DATA
    },
    scope: { accountGroupId: 'account-group:one' as AccountGroupId, chainId: 'chain' },
  }

  return { clock, engine, scans: () => scans, target }
}

describe('a portfolio sync', () => {
  test('that failed is tried again a few seconds later, not a minute later', async () => {
    const { clock, engine, scans, target } = engineScanning(['fail', 'ok'])

    await engine.refresh(target)
    expect((await engine.getSnapshot(target)).error).toBe('not listening yet')

    clock.advance(6_000)
    await engine.getSnapshot(target)
    await engine.getSnapshot(target)

    expect(scans()).toBe(2)
    expect((await engine.getSnapshot(target)).error).toBeNull()
  })

  test('that succeeded waits a minute before the next', async () => {
    const { clock, engine, scans, target } = engineScanning(['ok'])

    await engine.refresh(target)
    clock.advance(30_000)
    await engine.getSnapshot(target)

    expect(scans()).toBe(1)
  })

  test('is due at once when the coins moved after it, or while it ran', async () => {
    const { engine, scans, target } = engineScanning([])

    await engine.refresh(target)
    engine.outdate(target.scope)
    await engine.syncTarget(target)
    expect(scans()).toBe(2)

    await engine.syncTarget(target)
    expect(scans()).toBe(2)

    const scanned = Promise.withResolvers<typeof DATA>()
    const running = engine.refresh({ ...target, scan: () => scanned.promise })

    await Promise.resolve()
    engine.outdate(target.scope)
    scanned.resolve(DATA)
    await running
    await engine.syncTarget(target)
    expect(scans()).toBe(3)

    await engine.syncTarget(target)
    expect(scans()).toBe(3)
  })
})
