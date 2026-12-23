import { LightningError, type WithdrawReview } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  lbtcAssetIdFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  seedHoldings,
  seedSelection,
  selectionFixture,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import { lbtcNodeReviewFixture, seedNodeReview, usdtNodeReviewFixture } from '../../fixtures'

export default {} satisfies Meta

const routeOf = (direction: 'in' | 'out', assetId?: string): Href => ({
  pathname: '/lightning/[chainId]/move',
  params: { chainId: liquidTestnetFixture.id, direction, ...(assetId && { assetId }) },
})

function seedNode(client: QueryClient) {
  seedSelection(client)
  seedLightningOn(client)
}

function seedWallet(client: QueryClient) {
  seedNode(client)
  seedHoldings(client)
}

/** Move to wallet with the node reviewed as `review`. */
const toWalletStory = (review: WithdrawReview) =>
  appStory({
    route: routeOf('out', review.assetId),
    cache: client => {
      seedWallet(client)
      seedNodeReview(client, review)
    },
  })

// Top up your node: the wallet's funds to the node.

export const TopUp = appStory({ route: routeOf('in'), cache: seedWallet })

export const TopUpIssuedAsset = appStory({
  route: routeOf('in', usdtAssetIdFixture),
  cache: seedWallet,
})

export const TopUpLoading = appStory({ route: routeOf('in'), cache: seedNode })

export const TopUpLoadFailed = appStory({
  route: routeOf('in'),
  cache: client => {
    seedNode(client)
    seedQueryError(
      client,
      walletQueries.holdings(selectionFixture),
      new Error('The wallet is locked'),
    )
  },
})

// Move to wallet: what is free on the node back to the wallet.

export const ToWallet = toWalletStory(lbtcNodeReviewFixture)

/** Only the reserve is on the node: nothing to move. */
export const ToWalletNothingFree = toWalletStory({
  ...lbtcNodeReviewFixture,
  available: '25000000',
  free: '0',
})

export const ToWalletIssuedAsset = toWalletStory(usdtNodeReviewFixture)

/** An issued asset whose fee balance is short: it is topped up first, one more step. */
export const ToWalletFeeBalanceShort = toWalletStory({
  ...usdtNodeReviewFixture,
  feeBalance: '0',
  feeBalanceTopUp: { amount: '5000000', from: 'node' },
})

export const ToWalletLoadFailed = appStory({
  route: routeOf('out'),
  cache: client => {
    seedWallet(client)
    seedQueryError(
      client,
      lightningQueries.withdrawReview(liquidScopeFixture, {
        assetId: lbtcAssetIdFixture,
        amount: { all: true },
      }),
      new LightningError('unavailable', 'The node did not answer'),
    )
  },
})
