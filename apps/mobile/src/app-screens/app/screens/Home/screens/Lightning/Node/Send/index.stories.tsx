import type { WithdrawReview } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import { seedNodeRunning } from '@/storybook/fixtures/lightning'
import {
  lbtcAssetIdFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
} from '@/storybook/fixtures/wallet'
import { seedMutation, seedQueryError } from '@/storybook/query-cache'

import { lbtcNodeReviewFixture, seedNodeReview, usdtNodeReviewFixture } from '../../../fixtures'

export default {} satisfies Meta

const address = 'tex1qg3m8n2p4q6r8s0t2u4v6w8x0y2z4a6b8c0d2e4'
const sentTxid = '9f1c2a7be04d3e8f61a5c0d2b7e9f4a3c6d8e1f0b2a4c6d8e0f1a3b5c7d9e1f3'

const routeOf = (assetId: string, via?: 'address'): Href => ({
  pathname: '/lightning/[chainId]/node/send',
  params: { chainId: liquidTestnetFixture.id, assetId, ...(via && { via }) },
})

function seedSend(client: QueryClient, review: WithdrawReview) {
  seedNodeRunning(client)
  seedNodeReview(client, review)
  client.setQueryData(walletQueries.paymentInput(liquidScopeFixture, address).queryKey, {
    status: 'valid',
    request: { address, family: 'liquid', details: { confidential: false } },
  })
}

/** The steps of a send to the address above, typed by hand. */
const toAddress = (review: WithdrawReview, send?: () => Promise<unknown>) =>
  appStory({
    route: routeOf(review.assetId, 'address'),
    cache: client => {
      seedSend(client, review)
      if (send) seedMutation(client, lightningMutations.nodeSend(liquidScopeFixture), send)
    },
  })

/** Back to the wallet, or to any address. */
export const Default = appStory({
  route: routeOf(lbtcAssetIdFixture),
  cache: client => seedSend(client, lbtcNodeReviewFixture),
})

/** Only the reserve is on the node: nothing can leave. */
export const NothingFree = appStory({
  route: routeOf(lbtcAssetIdFixture),
  cache: client => seedSend(client, { ...lbtcNodeReviewFixture, available: '25000000', free: '0' }),
})

/** The network's coin: a fee speed to pick, the reserve stays. */
export const ToAddress = toAddress(lbtcNodeReviewFixture, async () => ({ txid: sentTxid }))

/** An issued asset: the node's coin pays its fee. */
export const IssuedAsset = toAddress(usdtNodeReviewFixture)

/** An issued asset whose fee the node can't pay: it is topped up first. */
export const FeesShort = toAddress({ ...usdtNodeReviewFixture, nativeTopUp: '5000000' })

/** The node refused: nothing was sent. */
export const Refused = toAddress(lbtcNodeReviewFixture, async () => {
  throw new Error('The node refused')
})

export const Loading = appStory({
  route: routeOf(lbtcAssetIdFixture),
  cache: client => seedNodeRunning(client),
})

export const LoadFailed = appStory({
  route: routeOf(lbtcAssetIdFixture),
  cache: client => {
    seedNodeRunning(client)
    seedQueryError(
      client,
      lightningQueries.withdrawReview(liquidScopeFixture, {
        assetId: lbtcAssetIdFixture,
        amount: { all: true },
      }),
      new Error('The node is unreachable'),
    )
  },
})
