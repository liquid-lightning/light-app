import type { BitcoinChainSettings } from './bitcoin/chains/BitcoinChainRecord'
import type { LiquidChainSettings } from './liquid/chains/LiquidChainRecord'
import type { LiquidAssetMetadata } from './liquid/domain/LiquidAsset'

/**
 * The chain families the wallet supports and the models each one fills in: the single source of
 * truth of `ChainFamily`. Every family gives the same flows (`ChainFamilyModule`); only these
 * models and the implementation differ.
 *
 * Adding a family is one step here: add its entry to `ChainFamilyModels`. `tsc` then names every
 * place the family is still missing: `CHAIN_FAMILIES` below, the family registry of
 * `createWalletCore` (`satisfies ChainFamilyRegistry`) and every other registry keyed by
 * `ChainFamily`. Filling those in (the family's `ChainFamilyModule` first) makes the build green.
 */
export type ChainFamilyModels = {
  liquid: {
    /** What a Liquid chain record's `settings` hold. */
    chainSettings: LiquidChainSettings
    /** The confidential address is the primary one; this is its unconfidential twin. */
    receiveDetails: { explicitAddress: string }
    recipientDetails: { confidential: boolean }
    /** The asset registry's view of the asset. */
    assetDetails: LiquidAssetMetadata
    feeDetails: { feeRateSatPerKvb: number; targetBlocks: number }
  }
  bitcoin: {
    /** What a Bitcoin chain record's `settings` hold. */
    chainSettings: BitcoinChainSettings
    /** One BIP-84 (bc1q) address: nothing beside it. */
    receiveDetails: Record<string, never>
    recipientDetails: Record<string, never>
    /** The chain's coin only: nothing beside its name and symbol. */
    assetDetails: Record<string, never>
    feeDetails: { feeRateSatPerKvb: number; targetBlocks: number }
  }
}

export type ChainFamily = keyof ChainFamilyModels

/** The models every family fills in. */
export type ChainFamilyModel = keyof ChainFamilyModels[ChainFamily]

/**
 * `T` with the `{ family, details }` of the model `K`, for each family in `F` (every family by
 * default): narrows on `family`. It indexes one map by `F`, so a value of one family, even a
 * generic one, is a value of every family.
 */
export type WithFamilyDetails<
  T,
  K extends ChainFamilyModel,
  F extends ChainFamily = ChainFamily,
> = {
  [G in ChainFamily]: T & { family: G; details: ChainFamilyModels[G][K] }
}[F]

/** `{ family, details }` for each family in `F` (every family by default): narrows on `family`. */
export type FamilyDetails<
  K extends ChainFamilyModel,
  F extends ChainFamily = ChainFamily,
> = WithFamilyDetails<unknown, K, F>

/** Fails to compile, naming the missing families, unless `families` lists every family. */
function everyFamily<const T extends readonly ChainFamily[]>(
  families: T &
    ([Exclude<ChainFamily, T[number]>] extends [never]
      ? unknown
      : { missingFamilies: Exclude<ChainFamily, T[number]> }),
): T {
  return families
}

/** Every family once, in the order the app lists them. */
export const CHAIN_FAMILIES = everyFamily(['liquid', 'bitcoin'])
