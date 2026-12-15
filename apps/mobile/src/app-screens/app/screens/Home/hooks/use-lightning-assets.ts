import type { LightningAsset, LightningScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { walletQueries } from '@/api/modules/wallet'
import { shortId } from '@/helpers/formatters'

import type { MsatDisplayAsset } from './use-msat-format'

/** An asset Lightning amounts are shown and typed in. */
export type LightningDisplayAsset = Pick<
  LightningAsset,
  'rawAssetId' | 'symbol' | 'name' | 'precision' | 'isNative' | 'price'
>

// light-app names an asset the provider does not list by its id's start.
const UNLISTED_ID_HEAD = 6
const UNLISTED_ID_TAIL = 5

/**
 * The assets Lightning moves on the scope: the chain's native asset first, then
 * every issued asset the provider supports. The native asset comes from the
 * wallet once a sync produced data, since the node's list may leave it out,
 * else from the node's list. `isEnabled` false leaves the node's list unread.
 */
export function useLightningAssets(scope: LightningScope, isEnabled = true) {
  const walletNative = useQuery({
    ...walletQueries.portfolio(scope),
    select: snapshot => snapshot.data?.assets.find(asset => asset.isNative),
  }).data
  const providerAssets = useQuery({ ...lightningQueries.assets(scope), enabled: isEnabled })

  const providedNative = providerAssets.data?.find(asset => asset.isNative)
  const native: LightningDisplayAsset | undefined = walletNative
    ? {
        rawAssetId: walletNative.rawAssetId,
        symbol: walletNative.symbol,
        name: walletNative.name,
        precision: walletNative.decimals,
        isNative: true,
        price: providedNative?.price ?? null,
      }
    : providedNative
  const issued = (providerAssets.data ?? []).filter(
    asset => !asset.isNative && asset.rawAssetId !== native?.rawAssetId,
  )

  /** The asset of `rawAssetId`, when known. */
  const find = (rawAssetId: string): LightningDisplayAsset | undefined =>
    rawAssetId === native?.rawAssetId
      ? native
      : issued.find(asset => asset.rawAssetId === rawAssetId)

  return {
    /** Undefined until the wallet synced once or the node's list is read. */
    native,
    /** Issued assets; empty until the node's list is read. */
    issued,
    /** Native first; empty until the native asset is known. */
    all: native ? [native, ...issued] : [],
    find,
    /** How to show an amount of any asset: one the provider does not list shows its shortened id, in base units. */
    assetOf: (rawAssetId: string): MsatDisplayAsset =>
      find(rawAssetId) ?? {
        isNative: false,
        precision: 0,
        symbol: shortId(rawAssetId, UNLISTED_ID_HEAD, UNLISTED_ID_TAIL),
      },
    /** The node's asset list, for its loading and failure states. */
    providerAssets,
  }
}
