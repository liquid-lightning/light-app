import type { LightningFaucet } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import {
  accountGroupFixture,
  lbtcAssetIdFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import { seedNodeRunning } from '../fixtures'

export default {} satisfies Meta

const route: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/faucet',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
}

const HOUR_MS = 3_600_000

const claimableFaucet: LightningFaucet = {
  enabled: true,
  amount: '10000000',
  balance: '2500000000',
  intervalSecs: 86_400,
  nextClaimAt: null,
  unlimited: false,
}

const usdtFaucet: LightningFaucet = {
  enabled: true,
  amount: '1000000000000',
  balance: '50000000000000',
  intervalSecs: 3_600,
  nextClaimAt: null,
  unlimited: false,
}

function seedFaucet(client: QueryClient, faucet: LightningFaucet, assetId = lbtcAssetIdFixture) {
  seedNodeRunning(client)
  client.setQueryData(lightningQueries.faucet(liquidScopeFixture, assetId).queryKey, faucet)
}

/** The native asset's faucet, a claim possible now. */
export const Default = appStory({ route, cache: client => seedFaucet(client, claimableFaucet) })

/** The issued asset picked. */
export const IssuedAsset = appStory({
  route: {
    pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/faucet',
    params: {
      accountGroupId: accountGroupFixture.id,
      chainId: liquidTestnetFixture.id,
      assetId: usdtAssetIdFixture,
    },
  },
  cache: client => seedFaucet(client, usdtFaucet, usdtAssetIdFixture),
})

// The countdown runs against the device's clock, so the next claim is set from when the story opens.

/** Claimed recently: the countdown to the next claim. */
export const CoolingDown = appStory({
  route,
  cache: client =>
    seedFaucet(client, { ...claimableFaucet, nextClaimAt: Date.now() + 5 * HOUR_MS }),
})

/** The next claim more than a day away: the countdown shows days. */
export const CoolingDownDays = appStory({
  route,
  cache: client =>
    seedFaucet(client, {
      ...claimableFaucet,
      intervalSecs: 172_800,
      nextClaimAt: Date.now() + 30 * HOUR_MS,
    }),
})

export const Unlimited = appStory({
  route,
  cache: client => seedFaucet(client, { ...claimableFaucet, unlimited: true }),
})

/** The faucet holds less than one claim. */
export const NearlyEmpty = appStory({
  route,
  cache: client => seedFaucet(client, { ...claimableFaucet, balance: '4000000' }),
})

export const NoFaucet = appStory({
  route,
  cache: client => seedFaucet(client, { ...claimableFaucet, enabled: false }),
})

export const Loading = appStory({ route, cache: client => seedNodeRunning(client) })

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedNodeRunning(client)
    seedQueryError(
      client,
      lightningQueries.faucet(liquidScopeFixture, lbtcAssetIdFixture),
      new Error('The faucet is unreachable'),
    )
  },
})

/** The node's assets could not be read. */
export const AssetsLoadFailed = appStory({
  route,
  cache: client => {
    seedNodeRunning(client)
    const assets = lightningQueries.assets(liquidScopeFixture)
    client.removeQueries({ queryKey: assets.queryKey, exact: true })
    seedQueryError(client, assets, new Error('The node is unreachable'))
  },
})
