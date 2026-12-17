import { createContext, useContext } from 'react'

import type { MapScreen } from './map-data'

/** What the map's screen nodes share: the open screen and the story each one shows. */
export type ScreenSelection = {
  openScreen: (screen: MapScreen) => void
  storyIndex: (screenId: string) => number
  showStory: (screenId: string, index: number) => void
}

export const ScreenSelectionContext = createContext<ScreenSelection | null>(null)

export function useScreenSelection() {
  const selection = useContext(ScreenSelectionContext)

  if (!selection) throw new Error('Screen nodes must be rendered inside the map')

  return selection
}
