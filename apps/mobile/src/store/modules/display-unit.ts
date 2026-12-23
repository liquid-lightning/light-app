import { z } from 'zod'
import { create } from 'zustand'
import { combine, createJSONStorage, persist } from 'zustand/middleware'

import { zustandStorage } from '@/store/helpers'

/**
 * The units a native coin (BTC, L-BTC) reads in, everywhere it shows: on Home, in activity,
 * on Lightning: whole coins, or sats. Issued assets always read in their own whole units.
 */
export const DISPLAY_UNITS = ['coin', 'sat'] as const

export type DisplayUnit = (typeof DISPLAY_UNITS)[number]

const persistedSchema = z.object({ unit: z.enum(DISPLAY_UNITS) })

// MMKV reads synchronously, so the stored choice is in place before the first render and no
// hydration gate is needed. A stored value this version cannot read leaves whole coins.
const useDisplayUnitStore = create(
  persist(
    combine({ unit: 'coin' as DisplayUnit }, setState => ({
      setUnit: (unit: DisplayUnit) => setState({ unit }),
    })),
    {
      name: 'display-unit',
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

/** The unit native coins show in (Settings › Display unit); survives restarts. */
export const displayUnitStore = {
  useStore: useDisplayUnitStore,
}
