import type { AssetId, LightningAsset, LightningScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { shownAssetId } from '@/common/chain-families'
import { shortId } from '@/helpers/formatters'

import type { MsatDisplayAsset } from './use-msat-format'

/** An asset Lightning amounts are shown and typed in. */
export type LightningDisplayAsset = Pick<
  LightningAsset,
  'assetId' | 'symbol' | 'name' | 'precision' | 'isNative' | 'price'
>

// light-app names an asset the provider does not list by its id's start.
const UNLISTED_ID_HEAD = 6
const UNLISTED_ID_TAIL = 5

/**
 * The assets Lightning moves on the scope: the chain's native asset first, then
 * every issued asset the provider supports. The native asset is named as the
 * account's holdings name it once a source read it, since the node's list may
 * leave it out, else as the node's list does. An unlisted asset is named as its
 * family shows asset ids; unknown, by its whole id. `isEnabled` false leaves the
 * node's list unread.
 */
export function useLightningAssets(scope: LightningScope, isEnabled = true) {
  const selection = useWalletSelection()
  const nativeHolding = useQuery({
    ...walletQueries.holdings(selection),
    select: holdings =>
      holdings.assets?.find(holding => holding.chainId === scope.chainId && holding.isNative),
  }).data
  const providerAssets = useQuery({ ...lightningQueries.assets(scope), enabled: isEnabled })
  const chain = selection.selected.find(candidate => candidate.chain.id === scope.chainId)?.chain
  const providedNative = providerAssets.data?.find(asset => asset.isNative)
  const native: LightningDisplayAsset | undefined = nativeHolding
    ? {
        assetId: nativeHolding.assetId,
        symbol: nativeHolding.symbol,
        name: nativeHolding.name,
        precision: nativeHolding.decimals,
        isNative: true,
        price: providedNative?.price ?? null,
      }
    : providedNative
  const issued = (providerAssets.data ?? []).filter(
    asset => !asset.isNative && asset.assetId !== native?.assetId,
  )

  /** The asset of `assetId`, when known. */
  const find = (assetId: AssetId): LightningDisplayAsset | undefined =>
    assetId === native?.assetId ? native : issued.find(asset => asset.assetId === assetId)

  return {
    /** Undefined until a source read the account's holdings or the node's list is read. */
    native,
    /** Issued assets; empty until the node's list is read. */
    issued,
    /** Native first; empty until the native asset is known. */
    all: native ? [native, ...issued] : [],
    find,
    /** How to show an amount of any asset: one the provider does not list shows its shortened id, in base units. */
    assetOf: (assetId: AssetId): MsatDisplayAsset =>
      find(assetId) ?? {
        isNative: false,
        precision: 0,
        symbol: shortId(
          (chain && shownAssetId(chain, assetId)) ?? assetId,
          UNLISTED_ID_HEAD,
          UNLISTED_ID_TAIL,
        ),
      },
    /** The node's asset list, for its loading and failure states. */
    providerAssets,
  }
}
