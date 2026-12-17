import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  liquidTestnetFixture,
  seedHoldings,
  seedSelection,
  selectionFixture,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

export default {} satisfies Meta

const route: Href = {
  pathname: '/lightning/[chainId]/top-up',
  params: { chainId: liquidTestnetFixture.id },
}

function seedNode(client: QueryClient) {
  seedSelection(client)
  seedLightningOn(client)
}

function seedWallet(client: QueryClient) {
  seedNode(client)
  seedHoldings(client)
}

export const Default = appStory({ route, cache: seedWallet })

/** Opened from an issued asset's page: that asset is chosen. */
export const IssuedAsset = appStory({
  route: {
    pathname: '/lightning/[chainId]/top-up',
    params: { chainId: liquidTestnetFixture.id, assetId: usdtAssetIdFixture },
  },
  cache: seedWallet,
})

export const Loading = appStory({ route, cache: seedNode })

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedNode(client)
    seedQueryError(
      client,
      walletQueries.holdings(selectionFixture),
      new Error('The wallet is locked'),
    )
  },
})
