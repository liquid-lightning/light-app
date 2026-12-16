import { z } from 'zod'

import type { KeyValueStore } from '../ports'
import type { AutoLockMinutes } from './types'

export const AUTO_LOCK_MINUTES_STORAGE_KEY = 'wallet-vault:auto-lock-minutes'

export const AUTO_LOCK_MINUTES_OPTIONS = [5, 15, 30, 60, 0] as const satisfies AutoLockMinutes[]

export const DEFAULT_AUTO_LOCK_MINUTES: AutoLockMinutes = 15

const autoLockMinutesSchema = z.literal(AUTO_LOCK_MINUTES_OPTIONS)

const autoLockSettingSchema = z.object({
  minutes: autoLockMinutesSchema,
  version: z.literal(1),
})

/** The stored setting (`{ version: 1, minutes }`); the default when absent or unreadable. */
export function readAutoLockMinutes(kv: KeyValueStore): AutoLockMinutes {
  const raw = kv.getString(AUTO_LOCK_MINUTES_STORAGE_KEY)

  if (raw === undefined) return DEFAULT_AUTO_LOCK_MINUTES

  try {
    return autoLockSettingSchema.parse(JSON.parse(raw)).minutes
  } catch {
    return DEFAULT_AUTO_LOCK_MINUTES
  }
}

/** Persists `minutes`, falling back to the default for a value outside the options. */
export function writeAutoLockMinutes(kv: KeyValueStore, minutes: number): AutoLockMinutes {
  const parsed = autoLockMinutesSchema.safeParse(minutes)
  const normalized = parsed.success ? parsed.data : DEFAULT_AUTO_LOCK_MINUTES

  kv.set(AUTO_LOCK_MINUTES_STORAGE_KEY, JSON.stringify({ minutes: normalized, version: 1 }))

  return normalized
}
