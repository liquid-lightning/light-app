import type { AccountHoldings } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'

import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  holdingsFixture,
  seedHoldings,
  seedSelection,
  selectionFixture,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import { seedLightningUnavailable } from '../fixtures'

export default {} satisfies Meta

/** No source read yet: every network's first sync runs. */
const syncingHoldings: AccountHoldings = {
  ...holdingsFixture,
  chains: holdingsFixture.chains.map(chain => ({
    ...chain,
    sources: { onchain: { state: 'loading' }, lightning: null },
  })),
  assets: null,
}

/** Every source failed before reading anything. */
const failedHoldings: AccountHoldings = {
  ...syncingHoldings,
  chains: holdingsFixture.chains.map(chain => ({
    ...chain,
    sources: { onchain: { state: 'error', error: 'The server did not answer' }, lightning: null },
  })),
}

/** Every network read, nothing held. */
const emptyHoldings: AccountHoldings = { ...holdingsFixture, assets: [] }

function seedForm(client: QueryClient) {
  seedSelection(client)
  seedHoldings(client)
  seedLightningUnavailable(client)
}

/** The form on the first asset, L-BTC. */
export const Default = appStory({ route: '/send', cache: seedForm })

/** The form on the asset the route asks for. */
export const RequestedAsset = appStory({
  route: { pathname: '/send', params: { assetId: usdtAssetIdFixture } },
  cache: seedForm,
})

/** Lightning on for the asset's network: the recipient also takes a Lightning request. */
export const WithLightning = appStory({
  route: '/send',
  cache: client => {
    seedForm(client)
    seedLightningOn(client)
  },
})

export const Loading = appStory({ route: '/send', cache: seedSelection })

export const Syncing = appStory({
  route: '/send',
  cache: client => {
    seedSelection(client)
    seedHoldings(client, syncingHoldings)
  },
})

export const SyncFailed = appStory({
  route: '/send',
  cache: client => {
    seedSelection(client)
    seedHoldings(client, failedHoldings)
  },
})

export const LoadFailed = appStory({
  route: '/send',
  cache: client => {
    seedSelection(client)
    seedQueryError(
      client,
      walletQueries.holdings(selectionFixture),
      new Error('The wallet is locked'),
    )
  },
})

export const NoAssets = appStory({
  route: '/send',
  cache: client => {
    seedSelection(client)
    seedHoldings(client, emptyHoldings)
  },
})
