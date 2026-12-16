import type { LightningAssetIds } from '../../../lightning/chainAdapter'
import { LightningError } from '../../../lightning/errors'
import type { WalletNative } from '../../../ports'
import { createLwkNetwork } from '../adapters/lwk/createLwkNetwork'
import type { LiquidChainRecord } from '../chains/LiquidChainRecord'
import { toLiquidAssetId } from '../domain/validation'

/** How the Lightning provider's asset plugins name the policy asset (light-app `Format.kt:98-106`). */
export const PROVIDER_LBTC_ASSET_ID = 'lbtc'

const HEX_64 = /^[0-9a-f]{64}$/

/**
 * `chain`'s assets as the Lightning provider names them: its policy asset (L-BTC) is `lbtc`, which
 * older asset plugin builds report by its own id (light-app `normalizeAssetId`); an issued asset is
 * its hex id, which the wallet keeps lowercase in its ELIP-144 id.
 */
export function liquidLightningAssetIds(
  lwk: WalletNative,
  chain: LiquidChainRecord,
): LightningAssetIds {
  const policyAsset = createLwkNetwork(lwk, chain).policyAsset().toString()
  const native = toLiquidAssetId(chain.id, policyAsset)
  const issuedPrefix = `${chain.id}/elip144:`
  const isPolicyAsset = (providerAssetId: string) =>
    providerAssetId === PROVIDER_LBTC_ASSET_ID || providerAssetId.toLowerCase() === policyAsset

  return {
    native,
    providerNative: { id: PROVIDER_LBTC_ASSET_ID, matches: isPolicyAsset },
    toProvider(assetId) {
      if (assetId === native) return PROVIDER_LBTC_ASSET_ID

      const rawAssetId = assetId.startsWith(issuedPrefix) ? assetId.slice(issuedPrefix.length) : ''

      if (!HEX_64.test(rawAssetId)) {
        throw new LightningError('invalid-request', `Not an asset of ${chain.id}: ${assetId}`)
      }

      return rawAssetId
    },
    toWallet(providerAssetId) {
      if (isPolicyAsset(providerAssetId)) return native

      const rawAssetId = providerAssetId.toLowerCase()

      if (!HEX_64.test(rawAssetId)) {
        throw new LightningError('provider', `Not a Liquid asset id: ${providerAssetId}`)
      }

      return toLiquidAssetId(chain.id, rawAssetId)
    },
  }
}
