import type { LightningFeeBalance, WithdrawReview } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import { seedNodeRunning } from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  lbtcAssetIdFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

export default {} satisfies Meta

const routeOf = (assetId: string): Href => ({
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/node-wallet/send',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id, assetId },
})

const lbtcReview: WithdrawReview = {
  assetId: lbtcAssetIdFixture,
  available: '50000000',
  free: '47240000',
  fee: '260000',
  reserve: '2500000',
  feeBalance: null,
  feeBalanceTopUp: null,
}

const usdtReview: WithdrawReview = {
  assetId: usdtAssetIdFixture,
  available: '2500000000000',
  free: '2500000000000',
  fee: '368000',
  reserve: null,
  feeBalance: '25000000',
  feeBalanceTopUp: null,
}

const feeBalanceFixture: LightningFeeBalance = {
  balance: '25000000',
  assetChannelMinimum: '5000000',
}

const reviewQuery = (assetId: string) =>
  lightningQueries.withdrawReview(liquidScopeFixture, { assetId, amount: { all: true } })

function seedReview(client: QueryClient, review: WithdrawReview, feeBalance = feeBalanceFixture) {
  seedNodeRunning(client)
  client.setQueryData(lightningQueries.feeBalance(liquidScopeFixture).queryKey, feeBalance)
  client.setQueryData(reviewQuery(review.assetId).queryKey, review)
}

/** The native asset's empty form. */
export const Default = appStory({
  route: routeOf(lbtcAssetIdFixture),
  cache: client => seedReview(client, lbtcReview),
})

/** The node has none of the asset confirmed. */
export const NothingToSend = appStory({
  route: routeOf(lbtcAssetIdFixture),
  cache: client => seedReview(client, { ...lbtcReview, available: '0', reserve: null }),
})

/** An issued asset: its fee comes from the fee balance. */
export const IssuedAsset = appStory({
  route: routeOf(usdtAssetIdFixture),
  cache: client => seedReview(client, usdtReview),
})

/** An issued asset with an empty fee balance: Continue stays off. */
export const NoFeeBalance = appStory({
  route: routeOf(usdtAssetIdFixture),
  cache: client =>
    seedReview(client, { ...usdtReview, feeBalance: '0' }, { ...feeBalanceFixture, balance: '0' }),
})

export const Loading = appStory({
  route: routeOf(lbtcAssetIdFixture),
  cache: client => seedNodeRunning(client),
})

export const LoadFailed = appStory({
  route: routeOf(lbtcAssetIdFixture),
  cache: client => {
    seedNodeRunning(client)
    seedQueryError(client, reviewQuery(lbtcAssetIdFixture), new Error('The node is unreachable'))
  },
})
