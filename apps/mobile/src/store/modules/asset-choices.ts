import type { AssetId } from '@repo/wallet-core'
import { z } from 'zod'
import { create } from 'zustand'
import { combine, createJSONStorage, persist } from 'zustand/middleware'

import { zustandStorage } from '@/store/helpers'

/** Where the person put an asset: on Home, or out of the asset list. */
export type AssetChoice = 'home' | 'hidden'

const persistedSchema = z.object({
  choices: z.record(z.string(), z.enum(['home', 'hidden'])),
  seenIds: z.array(z.string()),
})

// Only what a list shows: dapps address an asset by its id, so signing never depends on it.
// MMKV reads synchronously, so the choices are in place before the first render.
const useAssetChoicesStore = create(
  persist(
    combine(
      { choices: {} as Partial<Record<AssetId, AssetChoice>>, seenIds: [] as readonly AssetId[] },
      setState => ({
        /** `null` leaves the asset where its trust puts it. */
        choose: (assetId: AssetId, choice: AssetChoice | null) =>
          setState(({ choices: { [assetId]: _previous, ...rest } }) => ({
            choices: choice === null ? rest : { ...rest, [assetId]: choice },
          })),
        /** The list showed these assets: they are no longer new. */
        markSeen: (assetIds: readonly AssetId[]) =>
          setState(({ seenIds }) => {
            const added = assetIds.filter(assetId => !seenIds.includes(assetId))

            return added.length > 0 ? { seenIds: [...seenIds, ...added] } : {}
          }),
      }),
    ),
    {
      name: 'asset-choices',
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: ({ choices, seenIds }) => ({ choices, seenIds }),
      merge: (persisted, current) => {
        const parsed = persistedSchema.safeParse(persisted)

        return parsed.success ? { ...current, ...parsed.data } : current
      },
    },
  ),
)

/** Which assets the person put on Home or hid, and which ones they have seen; survives restarts. */
export const assetChoicesStore = {
  useStore: useAssetChoicesStore,
}
