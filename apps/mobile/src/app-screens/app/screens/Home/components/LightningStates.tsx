import type { ReactNode } from 'react'

import { useLightningState } from '@/app-screens/app/screens/Home/hooks/use-lightning-state'
import type { HeldPlace } from '@/app-screens/app/screens/Home/tokens'

/** A network's Lightning state for a token, with the reads it comes from. */
export type PlaceLightning = { place: HeldPlace } & ReturnType<typeof useLightningState>

type Props = {
  places: readonly HeldPlace[]
  children: (states: readonly PlaceLightning[]) => ReactNode
}

/** The Lightning state of each network, in the order given: one component reads one node. */
export function LightningStates({ places, children }: Props) {
  const [first, ...rest] = places

  if (!first) return children([])

  return (
    <PlaceState key={first.assetId} place={first}>
      {state => (
        <LightningStates places={rest}>{others => children([state, ...others])}</LightningStates>
      )}
    </PlaceState>
  )
}

function PlaceState({
  place,
  children,
}: {
  place: HeldPlace
  children: (state: PlaceLightning) => ReactNode
}) {
  const { holding, scopedChain } = place

  return children({
    place,
    ...useLightningState(scopedChain.scope, holding.assetId, holding.symbol),
  })
}
