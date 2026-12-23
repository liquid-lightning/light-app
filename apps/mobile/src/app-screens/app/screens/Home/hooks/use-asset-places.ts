import type { Holding } from '@repo/wallet-core'

import { copiesKnownSymbol, trustOf } from '@/app-screens/app/screens/Home/asset-trust'
import { isEmptied, positionOf } from '@/app-screens/app/screens/Home/holdings'
import { assetChoicesStore } from '@/store/modules/asset-choices'

/** Where an asset shows: on Home, under the list's "Other tokens", or only among the hidden. */
export type AssetPlace = 'home' | 'other' | 'hidden'

/**
 * Where an asset shows until the person says otherwise. Home takes what the app or the network's
 * registry names, and what the person has on Lightning. A copy of a known ticker and a token
 * nothing names wait in the list: anyone can send one. So does a token spent to the last unit.
 */
export function defaultPlaceOf(holding: Holding): Exclude<AssetPlace, 'hidden'> {
  if (isEmptied(holding)) return 'other'
  const trust = trustOf(holding)
  const isNamed = trust === 'known' || (trust === 'listed' && !copiesKnownSymbol(holding))

  return isNamed || positionOf(holding, 'lightning') !== undefined ? 'home' : 'other'
}

/** Where each asset shows: the person's choice, or else its default place. */
export function useAssetPlaces() {
  const choices = assetChoicesStore.useStore(state => state.choices)
  const seenIds = assetChoicesStore.useStore(state => state.seenIds)

  const placeOf = (holding: Holding): AssetPlace =>
    choices[holding.assetId] ?? defaultPlaceOf(holding)

  return {
    placeOf,
    /** Arrived, under "Other tokens" and not shown there before. */
    isNew: (holding: Holding) =>
      placeOf(holding) === 'other' && !isEmptied(holding) && !seenIds.includes(holding.assetId),
  }
}
