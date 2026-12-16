import { readAutoLockMinutes, writeAutoLockMinutes } from './auto-lock'
import type {
  CreateWalletSessionDependencies,
  WalletSession,
  WalletSessionCreateInput,
  WalletSessionStatus,
} from './types'

const MINUTE_MS = 60_000

export function createWalletSession(dependencies: CreateWalletSessionDependencies): WalletSession {
  const { clock, hooks, kv, vault } = dependencies
  const unlockedListeners = new Set<() => void>()
  const lockedListeners = new Set<() => void>()
  // In memory only: a new process starts locked, so there is nothing to carry over.
  let lastActivityAt: number | null = null
  // Creation requests by idempotency key: in flight or succeeded. Reset forgets them all.
  const createRequests = new Map<string, Promise<void>>()

  return {
    create,
    enforceAutoLock: async () => {
      const minutes = readAutoLockMinutes(kv)

      if (minutes === 0 || !vault.getStatus().isUnlocked) return false

      const now = clock.now()

      if (lastActivityAt === null) {
        lastActivityAt = now

        return false
      }

      if (now - lastActivityAt < minutes * MINUTE_MS) return false

      lock()

      return true
    },
    getAutoLockMinutes: () => readAutoLockMinutes(kv),
    getStatus: vault.getStatus,
    lock,
    onLocked: listener => subscribe(lockedListeners, listener),
    onUnlocked: listener => subscribe(unlockedListeners, listener),
    reset: async () => {
      createRequests.clear()
      endUnlockedPeriod()

      const status = await vault.reset()

      notify(lockedListeners)

      return status
    },
    setAutoLockMinutes: minutes => writeAutoLockMinutes(kv, minutes),
    storage: vault.storage,
    touchActivity: () => {
      lastActivityAt = clock.now()
    },
    unlock: async () => {
      await vault.unlock()

      try {
        await hooks.onUnlock(vault.storage())
      } catch (error) {
        // Listeners never heard of this unlock, so they do not hear of its rollback either.
        endUnlockedPeriod()
        vault.lock()

        throw error
      }

      return startUnlockedPeriod()
    },
  }

  async function create(input: WalletSessionCreateInput): Promise<WalletSessionStatus> {
    if (!input.seedMaterial) throw new Error('Missing seed material')
    if (!input.idempotencyKey) throw new Error('Missing idempotency key')

    const { idempotencyKey } = input
    let request = createRequests.get(idempotencyKey)

    if (!request) {
      request = createOnce(input)
      createRequests.set(idempotencyKey, request)
      // A failed request rolled its vault back, so the same key may run again.
      request.catch(() => {
        createRequests.delete(idempotencyKey)
      })
    }

    await request

    // The current status, not the one at creation: the wallet may have locked since.
    return vault.getStatus()
  }

  async function createOnce(input: WalletSessionCreateInput): Promise<void> {
    await vault.create()

    try {
      await hooks.onCreate(vault.storage(), input)
    } catch (error) {
      endUnlockedPeriod()
      await vault.reset()

      throw error
    }

    startUnlockedPeriod()
  }

  function lock(): WalletSessionStatus {
    endUnlockedPeriod()

    const status = vault.lock()

    notify(lockedListeners)

    return status
  }

  function startUnlockedPeriod(): WalletSessionStatus {
    lastActivityAt = clock.now()
    notify(unlockedListeners)

    return vault.getStatus()
  }

  function endUnlockedPeriod(): void {
    hooks.onLock()
    lastActivityAt = null
  }
}

function subscribe(listeners: Set<() => void>, listener: () => void): () => void {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

function notify(listeners: Set<() => void>): void {
  for (const listener of listeners) listener()
}
