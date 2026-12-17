/**
 * `react-native-mmkv` in a Storybook run (see metro.config.js): in-memory instances, empty at
 * launch, so stories never read or write what the app keeps on the device. Covers what the app
 * and the wallet core use.
 */
import { useCallback, useSyncExternalStore } from 'react'

type Value = string | number | boolean

class MemoryMMKV {
  private readonly values = new Map<string, Value>()
  private readonly listeners = new Set<(key: string) => void>()

  getString(key: string): string | undefined {
    const value = this.values.get(key)

    return typeof value === 'string' ? value : undefined
  }

  getNumber(key: string): number | undefined {
    const value = this.values.get(key)

    return typeof value === 'number' ? value : undefined
  }

  getBoolean(key: string): boolean | undefined {
    const value = this.values.get(key)

    return typeof value === 'boolean' ? value : undefined
  }

  set(key: string, value: Value): void {
    this.values.set(key, value)
    this.notify(key)
  }

  remove(key: string): boolean {
    const removed = this.values.delete(key)

    if (removed) this.notify(key)

    return removed
  }

  contains(key: string): boolean {
    return this.values.has(key)
  }

  getAllKeys(): string[] {
    return [...this.values.keys()]
  }

  clearAll(): void {
    const keys = this.getAllKeys()

    this.values.clear()
    for (const key of keys) this.notify(key)
  }

  addOnValueChangedListener(listener: (key: string) => void): { remove: () => void } {
    this.listeners.add(listener)

    return { remove: () => void this.listeners.delete(listener) }
  }

  private notify(key: string) {
    for (const listener of this.listeners) listener(key)
  }
}

const instances = new Map<string, MemoryMMKV>()

/** One instance per id, as on the device; the default one is `mmkv.default`. */
export function createMMKV(configuration?: { id?: string }): MemoryMMKV {
  const id = configuration?.id ?? 'mmkv.default'
  const existing = instances.get(id)

  if (existing) return existing

  const instance = new MemoryMMKV()

  instances.set(id, instance)

  return instance
}

export function useMMKVString(
  key: string,
  instance: MemoryMMKV = createMMKV(),
): [string | undefined, (value: string | undefined) => void] {
  const subscribe = useCallback(
    (onChange: () => void) =>
      instance.addOnValueChangedListener(changedKey => {
        if (changedKey === key) onChange()
      }).remove,
    [instance, key],
  )
  const value = useSyncExternalStore(subscribe, () => instance.getString(key))
  const setValue = useCallback(
    (next: string | undefined) => {
      if (next === undefined) {
        instance.remove(key)
        return
      }

      instance.set(key, next)
    },
    [instance, key],
  )

  return [value, setValue]
}
