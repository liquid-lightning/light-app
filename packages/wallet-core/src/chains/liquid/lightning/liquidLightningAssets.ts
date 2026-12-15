import type { LightningAssetIds } from '../../../lightning/contract'
import { WRAPPED_NATIVE_ASSET } from '../../../lightning/ember/wrappedAssetInvoice'
import type { LiquidNative } from '../../../ports'
import { createLwkNetwork } from '../adapters/lwk/createLwkNetwork'
import type { LiquidChainRecord } from '../chains/LiquidChainRecord'

/** `chain`'s policy asset (L-BTC) as a raw asset id. */
export function liquidNativeRawAssetId(lwk: LiquidNative, chain: LiquidChainRecord): string {
  return createLwkNetwork(lwk, chain).policyAsset().toString()
}

/**
 * The chain's asset ids as ember names them: its policy asset is `lbtc` (`Format.kt:98-106`), an
 * issued asset its hex id, which the wallet keeps lowercase.
 */
export function liquidLightningAssetIds(nativeRawAssetId: string): LightningAssetIds {
  return {
    nativeRawAssetId,
    toProvider: rawAssetId => (rawAssetId === nativeRawAssetId ? WRAPPED_NATIVE_ASSET : rawAssetId),
    toRaw: providerAssetId =>
      providerAssetId === WRAPPED_NATIVE_ASSET ? nativeRawAssetId : providerAssetId.toLowerCase(),
  }
}
