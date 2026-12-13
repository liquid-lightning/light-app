import { create } from 'zustand'
import { combine, createJSONStorage, persist } from 'zustand/middleware'

import { zustandStorage } from '@/store/helpers'

// MMKV reads synchronously, so the stored choice is in place before the first
// render and no hydration gate is needed.
const useHiddenAmountsStore = create(
  persist(
    combine({ isHidden: false }, setState => ({
      toggle: () => setState(state => ({ isHidden: !state.isHidden })),
    })),
    {
      name: 'hidden-amounts',
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: state => ({ isHidden: state.isHidden }),
    },
  ),
)

/** Whether balances are masked on screen; the choice survives restarts. */
export const hiddenAmountsStore = {
  useStore: useHiddenAmountsStore,
}
