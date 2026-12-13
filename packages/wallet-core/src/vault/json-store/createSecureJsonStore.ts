import type { SecureVaultStorage } from '../types'
import type { CreateSecureJsonStoreInput, SecureJsonStore } from './SecureJsonStore'

export function createSecureJsonStore<TValue>(
  input: CreateSecureJsonStoreInput<TValue>,
): SecureJsonStore<TValue> {
  // One store owns one key: writes queue here, so `update` never reads a value another write of
  // this store is about to replace, whatever the storage implementation does.
  let writes: Promise<unknown> = Promise.resolve()

  // Async so a locked vault rejects rather than throws synchronously.
  const read = async (storage: SecureVaultStorage | undefined): Promise<TValue | null> => {
    const rawValue = await (storage ?? input.storage()).getItem(input.key)

    return rawValue === null ? null : decode(rawValue)
  }

  return {
    delete: storage => enqueue(() => (storage ?? input.storage()).deleteItem(input.key)),
    get: read,
    require: async storage => {
      const value = await read(storage)

      if (value === null) throw new Error(`Wallet item is missing: ${input.key}`)

      return value
    },
    set: (value, storage) =>
      enqueue(async () => {
        await (storage ?? input.storage()).setItem(input.key, JSON.stringify(value))

        return value
      }),
    update: (update, storage) =>
      enqueue(async () => {
        let nextValue: TValue | undefined

        await (storage ?? input.storage()).updateItem(input.key, rawValue => {
          nextValue = update(rawValue === null ? null : decode(rawValue))

          return JSON.stringify(nextValue)
        })

        return nextValue as TValue
      }),
  }

  function decode(rawValue: string): TValue {
    return input.parse(input.migrate(JSON.parse(rawValue) as unknown))
  }

  function enqueue<TResult>(task: () => Promise<TResult>): Promise<TResult> {
    const run = writes.then(task)

    writes = run.catch(() => undefined)

    return run
  }
}
