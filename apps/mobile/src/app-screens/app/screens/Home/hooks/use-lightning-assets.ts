import type {
  AssetId,
  ChainRecord,
  LightningAsset,
  LightningScope,
  PortfolioAsset,
} from '@repo/wallet-core'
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
 * The assets Lightning moves on a chain: the chain's native asset first, then
 * every issued asset the provider supports. The native asset comes from the
 * wallet (`walletNative`) once a sync produced data, since the node's list may
 * leave it out, else from the node's list (`providerAssets`). `chain` names an
 * unlisted asset as its family shows asset ids; unknown, by its whole id.
 */
export function lightningDisplayAssets(
  chain: ChainRecord | undefined,
  walletNative: PortfolioAsset | undefined,
  providerAssets: readonly LightningAsset[] | undefined,
) {
  const providedNative = providerAssets?.find(asset => asset.isNative)
  const native: LightningDisplayAsset | undefined = walletNative
    ? {
        assetId: walletNative.assetId,
        symbol: walletNative.symbol,
        name: walletNative.name,
        precision: walletNative.decimals,
        isNative: true,
        price: providedNative?.price ?? null,
      }
    : providedNative
  const issued = (providerAssets ?? []).filter(
    asset => !asset.isNative && asset.assetId !== native?.assetId,
  )

  /** The asset of `assetId`, when known. */
  const find = (assetId: AssetId): LightningDisplayAsset | undefined =>
    assetId === native?.assetId ? native : issued.find(asset => asset.assetId === assetId)

  return {
    /** Undefined until the wallet synced once or the node's list is read. */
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
  }
}

/**
 * The assets Lightning moves on the scope (`lightningDisplayAssets`).
 * `isEnabled` false leaves the node's list unread.
 */
export function useLightningAssets(scope: LightningScope, isEnabled = true) {
  const { selected } = useWalletSelection()
  const walletNative = useQuery({
    ...walletQueries.portfolio(scope),
    select: snapshot => snapshot.data?.assets.find(asset => asset.isNative),
  }).data
  const providerAssets = useQuery({ ...lightningQueries.assets(scope), enabled: isEnabled })
  const chain = selected.find(candidate => candidate.chain.id === scope.chainId)?.chain

  return {
    ...lightningDisplayAssets(chain, walletNative, providerAssets.data),
    /** The node's asset list, for its loading and failure states. */
    providerAssets,
  }
}
