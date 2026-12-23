import type { Holding, HoldingPosition, HoldingSource } from '@repo/wallet-core'

import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'

/** A holding's position in the source `S`. */
export type HoldingPositionOf<S extends HoldingSource> = Extract<HoldingPosition, { source: S }>

/** The holding's position in `source`; undefined while that source holds none of it. */
export function positionOf<S extends HoldingSource>(holding: Holding, source: S) {
  return holding.positions.find(
    (position): position is HoldingPositionOf<S> => position.source === source,
  )
}

/** The holding's asset, as amounts of it are typed and shown. */
export function displayAssetOf(holding: Holding): LightningDisplayAsset {
  const { assetId, decimals, isNative, name, symbol } = holding

  return { assetId, isNative, name, precision: decimals, symbol }
}
