import type { NetworkLike, UpdateLike, WolletLike } from '@repo/wallet-native'

import type { Clock, WalletNative, Logger } from '../../../../../ports'
import type {
  LiquidActivityEntry,
  LiquidActivityPage,
  LiquidAssetBalance,
} from '../../../application/backends/LiquidWalletBackend'
import type { LiquidChainRecord } from '../../../chains/LiquidChainRecord'
import { LIQUID_NATIVE_ASSET } from '../../../domain/LiquidAsset'
import { createLwkBlockchainClient } from '../createLwkBlockchainClient'
import { createLwkNetwork } from '../createLwkNetwork'
import { activityOfAsset, readAssetBalances, readWalletActivity } from '../wallet/readWalletData'
import type { AssetMetadata, AssetMetadataResolver } from '../wallet/resolveAssetMetadata'
import type { LiquidSentTransactions } from '../wallet/sentTransactions'

export type LiquidScanInput = {
  chain: LiquidChainRecord
  descriptor: string
  id: number
}

export type LiquidReadActivityInput = LiquidScanInput & {
  cursor: string | null
  limit: number
  rawAssetId: string | null
}

export type LiquidScanCoreDependencies = {
  clock: Clock
  logger: Logger
  lwk: WalletNative
  /** The asset registry lookups, shared with whatever else reads asset metadata. */
  metadataResolver: AssetMetadataResolver
  /** Sent and held transactions count against the wallet before the backend shows them. */
  sentTransactions: Pick<LiquidSentTransactions, 'applyTo'>
}

export type LiquidScanCore = {
  /** Scans a fresh wallet for `descriptor`; the update applies to any wallet of that descriptor. */
  scanFresh(input: LiquidScanInput): Promise<UpdateLike | null>
  /** Scans the cached wallet for `descriptor` and reads its balance of each asset. */
  scanAndRead(input: LiquidScanInput): Promise<LiquidAssetBalance[]>
  /** A page of the scanned wallet's activity; empty and not `isScanned` until `scanAndRead` landed. */
  readActivity(input: LiquidReadActivityInput): LiquidActivityPage
  /** Every transaction of the scanned wallet; none until `scanAndRead` landed. */
  readTxids(input: Omit<LiquidScanInput, 'id'>): ReadonlySet<string>
}

/** A scanned wallet. */
type ScannedWallet = {
  /** Its history as of the last scan that changed it. */
  activity: LiquidActivityEntry[]
  /** The sent transactions it lists ahead of the backend. */
  applied: Set<string>
  wollet: WolletLike
}

// Without registry metadata the decimals are unknown, so amounts stay in raw units.
const UNKNOWN_ASSET_DECIMALS = 0

function wolletCacheKey(input: { chain: LiquidChainRecord; descriptor: string }): string {
  return `${input.chain.id}:${input.chain.settings.policyAsset ?? ''}:${input.descriptor}`
}

export function createLiquidScanCore(deps: LiquidScanCoreDependencies): LiquidScanCore {
  const { clock, logger, lwk, metadataResolver, sentTransactions } = deps
  // Only scanned wallets: one still on its first scan has no activity to read.
  const wolletCache = new Map<string, ScannedWallet>()

  return {
    async scanFresh(input) {
      const network = createLwkNetwork(lwk, input.chain)
      const wollet = new lwk.Wollet(network, new lwk.WolletDescriptor(input.descriptor))
      const client = createLwkBlockchainClient(lwk, input.chain, network, logger)

      logger.debug('[liquid-sync] scan (fresh) fullScan…', {
        chainId: input.chain.id,
        id: input.id,
      })
      const scanStartedAt = clock.now()
      const update = await client.fullScan(wollet)

      logger.debug('[liquid-sync] scan (fresh) done', {
        hasUpdate: Boolean(update),
        id: input.id,
        ms: clock.now() - scanStartedAt,
      })

      return update ?? null
    },

    async scanAndRead(input) {
      const network = createLwkNetwork(lwk, input.chain)
      const cacheKey = wolletCacheKey(input)

      const cached = wolletCache.get(cacheKey)
      const { applied, wollet } = cached ?? {
        applied: new Set<string>(),
        wollet: new lwk.Wollet(network, new lwk.WolletDescriptor(input.descriptor)),
      }

      logger.debug('[liquid-sync] scanAndRead start', {
        cachedWollet: Boolean(cached),
        chainId: input.chain.id,
        id: input.id,
      })

      const client = createLwkBlockchainClient(lwk, input.chain, network, logger)

      logger.debug('[liquid-sync] fullScan…', { id: input.id })
      const scanStartedAt = clock.now()
      const update = await client.fullScan(wollet)

      logger.debug('[liquid-sync] fullScan done', {
        hasUpdate: Boolean(update),
        id: input.id,
        ms: clock.now() - scanStartedAt,
      })

      if (update) {
        // Drops every transaction the backend does not have: what stays listed, it shows.
        wollet.applyUpdate(update)
        applied.clear()
      }

      const appliedBefore = applied.size

      sentTransactions.applyTo({ descriptor: input.descriptor, lwk, wollet }, applied)

      const isUnchanged = !update && applied.size === appliedBefore
      const activity = cached && isUnchanged ? cached.activity : readWalletActivity(wollet)

      wolletCache.set(cacheKey, { activity, applied, wollet })

      const assets = await buildAssetBalances(
        metadataResolver,
        network,
        readAssetBalances(wollet, activity),
        network.policyAsset(),
      )

      logger.debug('[liquid-sync] scanAndRead done', {
        assetCount: assets.length,
        id: input.id,
        ms: clock.now() - scanStartedAt,
      })

      return assets
    },

    readActivity(input) {
      const scanned = wolletCache.get(wolletCacheKey(input))

      if (!scanned) return { isScanned: false, items: [], nextCursor: null }

      const all = activityOfAsset(scanned.activity, input.rawAssetId)
      const offset = parseActivityCursor(input.cursor)
      const items = all.slice(offset, offset + input.limit)
      const nextOffset = offset + items.length

      return {
        isScanned: true,
        items,
        nextCursor: nextOffset < all.length ? String(nextOffset) : null,
      }
    },

    readTxids(input) {
      return new Set(wolletCache.get(wolletCacheKey(input))?.activity.map(({ txid }) => txid))
    },
  }
}

function parseActivityCursor(cursor: string | null): number {
  if (cursor === null) return 0

  const parsed = Number.parseInt(cursor, 10)

  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0
}

async function buildAssetBalances(
  metadataResolver: AssetMetadataResolver,
  network: NetworkLike,
  balances: Map<string, bigint>,
  rawPolicyAssetId: string,
): Promise<LiquidAssetBalance[]> {
  const issuedRawAssetIds = [...balances.keys()].filter(
    rawAssetId => rawAssetId !== rawPolicyAssetId,
  )
  const metadata = await metadataResolver.resolveIssuedAssetMetadata(network, issuedRawAssetIds)

  const assets = [...balances].map(([rawAssetId, sats]) =>
    toAssetBalance(rawAssetId, sats, rawPolicyAssetId, metadata.get(rawAssetId)),
  )

  if (!assets.some(asset => asset.isNative)) {
    assets.push(toAssetBalance(rawPolicyAssetId, 0n, rawPolicyAssetId, undefined))
  }

  return [...assets].sort((a, b) => {
    if (a.isNative !== b.isNative) return a.isNative ? -1 : 1

    const diff = BigInt(b.amountSats) - BigInt(a.amountSats)

    return diff > 0n ? 1 : diff < 0n ? -1 : 0
  })
}

function toAssetBalance(
  rawAssetId: string,
  sats: bigint,
  rawPolicyAssetId: string,
  metadata: AssetMetadata | undefined,
): LiquidAssetBalance {
  const isNative = rawAssetId === rawPolicyAssetId
  const label = `${rawAssetId.slice(0, 4)}…${rawAssetId.slice(-4)}`

  if (isNative) {
    return {
      amountSats: sats.toString(),
      decimals: LIQUID_NATIVE_ASSET.decimals,
      isNative,
      metadata: { isNative, issuerDomain: null, verified: true },
      name: LIQUID_NATIVE_ASSET.name,
      rawAssetId,
      symbol: LIQUID_NATIVE_ASSET.symbol,
    }
  }

  return {
    amountSats: sats.toString(),
    decimals: metadata?.decimals ?? UNKNOWN_ASSET_DECIMALS,
    isNative,
    metadata: {
      isNative,
      issuerDomain: metadata?.issuerDomain ?? null,
      verified: metadata !== undefined,
    },
    name: metadata?.name ?? 'Unknown asset',
    rawAssetId,
    symbol: metadata?.symbol ?? label,
  }
}
