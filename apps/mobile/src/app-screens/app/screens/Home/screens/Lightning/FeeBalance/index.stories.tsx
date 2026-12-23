import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  liquidScopeFixture,
  liquidTestnetFixture,
  seedHoldings,
  seedSelection,
} from '@/storybook/fixtures/wallet'

import { lbtcNodeReviewFixture, seedNodeReview } from '../../fixtures'

export default {} satisfies Meta

const route: Href = {
  pathname: '/lightning/[chainId]/fee-balance',
  params: { chainId: liquidTestnetFixture.id },
}

function seedFeeBalance(client: QueryClient, free: string) {
  seedSelection(client)
  seedHoldings(client)
  seedLightningOn(client)
  seedNodeReview(client, { ...lbtcNodeReviewFixture, free })
  client.setQueryData(lightningQueries.feeBalance(liquidScopeFixture).queryKey, {
    balance: '2050000',
    assetChannelMinimum: '3000000',
  })
}

export const Default = appStory({ route, cache: client => seedFeeBalance(client, '24740000') })

/** The node's free coin is less than the usual top-up. */
export const NotEnough = appStory({ route, cache: client => seedFeeBalance(client, '1200000') })
