import { z } from 'zod'
import { create } from 'zustand'
import { combine, createJSONStorage, persist } from 'zustand/middleware'

import { zustandStorage } from '@/store/helpers'

/** light-app's display units for Lightning amounts (`Format.kt` `DisplayUnit`); `btc` is L-BTC. */
export const LIGHTNING_DISPLAY_UNITS = ['sat', 'msat', 'btc'] as const

export type LightningDisplayUnit = (typeof LIGHTNING_DISPLAY_UNITS)[number]

const persistedSchema = z.object({ unit: z.enum(LIGHTNING_DISPLAY_UNITS) })

// MMKV reads synchronously, so the stored choice is in place before the first
// render and no hydration gate is needed. A stored value this version cannot
// read leaves light-app's default, sat.
const useLightningDisplayUnitStore = create(
  persist(
    combine({ unit: 'sat' as LightningDisplayUnit }, setState => ({
      setUnit: (unit: LightningDisplayUnit) => setState({ unit }),
    })),
    {
      name: 'lightning-display-unit',
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: state => ({ unit: state.unit }),
      merge: (persisted, current) => {
        const parsed = persistedSchema.safeParse(persisted)

        return parsed.success ? { ...current, unit: parsed.data.unit } : current
      },
    },
  ),
)

/** The unit Lightning amounts show in (light-app Settings › Display unit); survives restarts. */
export const lightningDisplayUnitStore = {
  useStore: useLightningDisplayUnitStore,
}
