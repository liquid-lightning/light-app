import type { NetworkLike } from '@repo/liquid-native'

import type { Http, LiquidNative, Logger } from '../../../../../ports'
import { fetchWithTimeout } from '../../../../../shared/fetchWithTimeout'
import { type AssetMetadata, verifyRegistryEntry } from './verifyRegistryEntry'

export type { AssetMetadata } from './verifyRegistryEntry'

const REGISTRY_TIMEOUT_MS = 10_000

export type AssetMetadataResolverDependencies = {
  http: Http
  logger: Logger
  lwk: LiquidNative
}

export type AssetMetadataResolver = {
  resolveIssuedAssetMetadata(
    network: NetworkLike,
    issuedRawAssetIds: readonly string[],
  ): Promise<Map<string, AssetMetadata>>
}

/** Reads issued-asset metadata from the Blockstream registry, keeping only entries that commit to their asset. */
export function createAssetMetadataResolver({
  http,
  logger,
  lwk,
}: AssetMetadataResolverDependencies): AssetMetadataResolver {
  const metadataCache = new Map<string, AssetMetadata>()

  async function fetchVerified(
    registryUrl: string,
    rawAssetId: string,
  ): Promise<AssetMetadata | undefined> {
    try {
      const response = await fetchWithTimeout(
        http.fetch,
        `${registryUrl}/${rawAssetId}`,
        REGISTRY_TIMEOUT_MS,
      )

      if (!response.ok) return undefined

      const metadata = verifyRegistryEntry(lwk, rawAssetId, await response.json())

      if (metadata === undefined) {
        logger.warn('[liquid-sync] registry entry does not commit to its asset', { rawAssetId })
      }

      return metadata
    } catch (error) {
      logger.warn('[liquid-sync] asset registry lookup failed', { error, rawAssetId })

      return undefined
    }
  }

  return {
    async resolveIssuedAssetMetadata(network, issuedRawAssetIds) {
      const registryUrl = registryUrlOf(network)
      const resolved = new Map<string, AssetMetadata>()

      await Promise.all(
        issuedRawAssetIds.map(async rawAssetId => {
          const metadata =
            metadataCache.get(rawAssetId) ??
            (registryUrl === undefined ? undefined : await fetchVerified(registryUrl, rawAssetId))

          if (metadata === undefined) return

          metadataCache.set(rawAssetId, metadata)
          resolved.set(rawAssetId, metadata)
        }),
      )

      return resolved
    },
  }
}

function registryUrlOf(network: NetworkLike): string | undefined {
  if (network.isMainnet()) return 'https://assets.blockstream.info'
  if (network.isTestnet()) return 'https://assets-testnet.blockstream.info'

  return undefined
}
