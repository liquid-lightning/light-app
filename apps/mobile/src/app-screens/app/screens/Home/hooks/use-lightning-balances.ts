import type { LightningBalances, LightningScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'

import {
  type lightningDisplayAssets,
  type LightningDisplayAsset,
  useLightningAssets,
} from './use-lightning-assets'

/** One asset's amounts on the node, with what showing them needs to know of the asset. */
export type LightningAssetBalance = LightningBalances['assets'][number] & {
  asset: LightningDisplayAsset
}

/**
 * The node's amounts per asset: the native asset first and always, as light-app's
 * pager (`MainTab.kt:296`), then each issued asset in the provider's order.
 * Undefined until the native asset is known and the balances are read.
 */
export function lightningBalanceRows(
  assets: ReturnType<typeof lightningDisplayAssets>,
  balances: LightningBalances | undefined,
): LightningAssetBalance[] | undefined {
  if (!assets.native || !balances) return undefined

  const { native } = assets
  const listed = balances.assets.flatMap(balance => {
    const asset = assets.find(balance.assetId)

    return asset ? [{ ...balance, asset }] : []
  })
  // A node holding none of the native asset may not list it.
  const nativeRow: LightningAssetBalance = listed.find(row => row.asset.isNative) ?? {
    asset: native,
    assetId: native.assetId,
    inChannels: '0',
    moving: '0',
    onNode: '0',
    onNodeConfirmed: '0',
    canSend: '0',
    canReceive: '0',
  }

  return [nativeRow, ...listed.filter(row => !row.asset.isNative)]
}

/**
 * The node's amounts per asset (`lightningBalanceRows`). Read only while the
 * node runs (`isRunning`): every other state shows its own status instead.
 */
export function useLightningBalances(scope: LightningScope, isRunning: boolean) {
  const assets = useLightningAssets(scope, isRunning)
  const balances = useQuery({ ...lightningQueries.balances(scope), enabled: isRunning })

  return {
    /** Undefined until the wallet synced once and the balances are read. */
    rows: lightningBalanceRows(assets, balances.data),
    native: assets.native,
    feeBalance: balances.data?.feeBalance,
    isPending: balances.isPending,
    /** The first read failed: of the balances, or of the node's assets naming them. */
    isError:
      (!balances.data && balances.isError) ||
      (!assets.native && !assets.providerAssets.data && assets.providerAssets.isError),
    refetch: () => Promise.all([balances.refetch(), assets.providerAssets.refetch()]),
  }
}
