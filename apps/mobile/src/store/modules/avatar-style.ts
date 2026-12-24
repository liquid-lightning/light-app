import { z } from 'zod'
import { create } from 'zustand'
import { combine, createJSONStorage, persist } from 'zustand/middleware'

import { zustandStorage } from '@/store/helpers'

/** How the app draws the generated pictures of accounts, dapps and assets, in the picker's order. */
export const AVATAR_STYLES = [
  'glass',
  'marbles',
  'rings',
  'shapes',
  'squircles',
  'waves',
  'stripes',
  'weave',
  'shape-grid',
  'triangles',
  'identicon',
  'constellation',
  'initials',
] as const

export type AvatarStyle = (typeof AVATAR_STYLES)[number]

const persistedSchema = z.object({ style: z.enum(AVATAR_STYLES) })

// MMKV reads synchronously, so the stored choice is in place before the first render and no
// hydration gate is needed. A stored value this version cannot read leaves the default.
const useAvatarStyleStore = create(
  persist(
    combine({ style: 'rings' as AvatarStyle }, setState => ({
      setStyle: (style: AvatarStyle) => setState({ style }),
    })),
    {
      name: 'avatar-style',
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: state => ({ style: state.style }),
      merge: (persisted, current) => {
        const parsed = persistedSchema.safeParse(persisted)

        return parsed.success ? { ...current, style: parsed.data.style } : current
      },
    },
  ),
)

/** The style of generated avatars (Settings › Avatar style); survives restarts. */
export const avatarStyleStore = {
  useStore: useAvatarStyleStore,
}
