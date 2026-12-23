import type {
  LightningAsset,
  LightningAvailability,
  LightningBalances,
  LightningOperation,
  LightningScope,
  LightningStatus,
} from '@repo/wallet-core'
import type { QueryClient } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'

import { lbtcAssetIdFixture, liquidScopeFixture, usdtAssetIdFixture } from './wallet'

export const lightningAvailabilityFixture: LightningAvailability = {
  available: true,
  isTestNetwork: true,
}

/** What the passive read of a running node returns: no readiness, no assets. */
export const passiveOnStatusFixture: LightningStatus = {
  state: 'on',
  custody: 'service',
  readiness: null,
  assets: [],
}

/** A running node with a channel in each asset, as the active read returns it. */
export const activeOnStatusFixture: LightningStatus = {
  state: 'on',
  custody: 'service',
  readiness: 'ready',
  assets: [
    {
      assetId: lbtcAssetIdFixture,
      canSend: '340000000',
      canReceive: '160000000',
      readiness: 'ready',
    },
    {
      assetId: usdtAssetIdFixture,
      canSend: '1500000000000',
      canReceive: '3500000000000',
      readiness: 'ready',
    },
  ],
}

export const lbtcLightningAssetFixture: LightningAsset = {
  assetId: lbtcAssetIdFixture,
  providerAssetId: 'lbtc',
  symbol: 'L-BTC',
  name: 'Liquid Bitcoin',
  precision: 8,
  isNative: true,
  price: null,
}

export const usdtLightningAssetFixture: LightningAsset = {
  assetId: usdtAssetIdFixture,
  providerAssetId: 'usdt',
  symbol: 'USDt',
  name: 'Tether USD',
  precision: 8,
  isNative: false,
  // 1 USDt ≈ 1,000 sat.
  price: { fromAssetId: lbtcAssetIdFixture, ratePpm: '10000', feeBase: '1000' },
}

export const lightningAssetsFixture: LightningAsset[] = [
  lbtcLightningAssetFixture,
  usdtLightningAssetFixture,
]

export const lightningBalancesFixture: LightningBalances = {
  assets: [
    {
      assetId: lbtcAssetIdFixture,
      inChannels: '350000000',
      moving: '0',
      onNode: '50000000',
      onNodeConfirmed: '50000000',
      canSend: '340000000',
      canReceive: '160000000',
    },
    {
      assetId: usdtAssetIdFixture,
      inChannels: '1500000000000',
      moving: '0',
      onNode: '0',
      onNodeConfirmed: '0',
      canSend: '1500000000000',
      canReceive: '3500000000000',
    },
  ],
  feeBalance: '25000000',
}

/**
 * Lightning on for `scope`, its node running: what the Lightning guard, the node gate and the
 * pages over them read; nothing under way unless `operations` says so. Each part can be replaced for a story about that state.
 */
export function seedLightningOn(
  client: QueryClient,
  {
    scope = liquidScopeFixture,
    availability = lightningAvailabilityFixture,
    passive = passiveOnStatusFixture,
    active = activeOnStatusFixture,
    assets = lightningAssetsFixture,
    balances = lightningBalancesFixture,
    operations = [],
  }: {
    scope?: LightningScope
    availability?: LightningAvailability
    passive?: LightningStatus
    active?: LightningStatus
    assets?: LightningAsset[]
    balances?: LightningBalances
    operations?: LightningOperation[]
  } = {},
) {
  client.setQueryData(lightningQueries.availability(scope).queryKey, availability)
  client.setQueryData(lightningQueries.status(scope, 'passive').queryKey, passive)
  client.setQueryData(lightningQueries.status(scope, 'active').queryKey, active)
  client.setQueryData(lightningQueries.assets(scope).queryKey, assets)
  client.setQueryData(lightningQueries.balances(scope).queryKey, balances)
  client.setQueryData(lightningQueries.operations(scope).queryKey, operations)
}
