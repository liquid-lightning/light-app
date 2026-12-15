import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { LightningScope } from './contract'
import { markOutcomeUnknown } from './errors'

/**
 * Moves of money started on this phone, by idempotency key per scope, in memory. A key in flight
 * or done returns that move instead of moving again.
 */
export type KeyedMoves = {
  /**
   * Runs `move` under `idempotencyKey`. A failure of `move` frees the key, so a retry moves anew,
   * unless `outcomeUnknown` says the move may have happened despite it: then the error is marked
   * (`isLightningOutcomeUnknown`), the key stays bound and a retry rejects the same way.
   */
  run: <T>(
    scope: LightningScope,
    idempotencyKey: string,
    move: () => Promise<T>,
    outcomeUnknown: (error: unknown) => boolean,
  ) => Promise<T>
  removeAccount: (accountGroupId: AccountGroupId) => void
}

type Entry = { accountGroupId: AccountGroupId; result: Promise<unknown> }

const SEPARATOR = '::'

export function createKeyedMoves(): KeyedMoves {
  const entries = new Map<string, Entry>()

  return {
    run<T>(
      scope: LightningScope,
      idempotencyKey: string,
      move: () => Promise<T>,
      outcomeUnknown: (error: unknown) => boolean,
    ): Promise<T> {
      const key = [scope.accountGroupId, scope.chainId, idempotencyKey].join(SEPARATOR)
      const known = entries.get(key)

      // The entry holds the move's own promise, whose type `run`'s caller for this key set.
      if (known) return known.result as Promise<T>

      const result = move().catch((error: unknown) => {
        if (outcomeUnknown(error)) markOutcomeUnknown(error)
        else if (entries.get(key) === entry) entries.delete(key)

        throw error
      })
      const entry: Entry = { accountGroupId: scope.accountGroupId, result }

      entries.set(key, entry)

      return result
    },

    removeAccount(accountGroupId) {
      for (const [key, entry] of [...entries]) {
        if (entry.accountGroupId === accountGroupId) entries.delete(key)
      }
    },
  }
}
