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

/** The account has it, none of it in the wallet itself: an address can't be paid with it. */
export function isOnlyOnLightning(holding: Holding) {
  const inWallet = positionOf(holding, 'onchain')?.amount ?? '0'

  return inWallet === '0' && holding.total !== '0'
}

/**
 * A token the account had and spent to the last unit: listed for its history. A live channel in it
 * still takes payments, so it is not one.
 */
export function isEmptied(holding: Holding) {
  return (
    !holding.isNative &&
    holding.total === '0' &&
    positionOf(holding, 'lightning')?.hasChannel !== true
  )
}

/**
 * Another network shown has a coin of the same name, such as two Liquid test networks: only the
 * network tells them apart.
 */
export function sharesCoinName(holding: Holding, holdings: readonly Holding[]) {
  return (
    holding.isNative &&
    holdings.some(
      ({ chainId, isNative, symbol }) =>
        isNative && chainId !== holding.chainId && symbol === holding.symbol,
    )
  )
}

/** The holding's asset, as amounts of it are typed and shown. */
export function displayAssetOf(holding: Holding): LightningDisplayAsset {
  const { assetId, decimals, isNative, name, symbol } = holding

  return { assetId, isNative, name, precision: decimals, symbol }
}
