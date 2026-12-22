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
  seedHoldings,
  seedSelection,
} from '@/storybook/fixtures/wallet'
import { PresentedSheet } from '@/storybook/presented-sheet'
import { seedQueryError } from '@/storybook/query-cache'

import {
  emptyActivityPageFixture,
  lbtcHeldTransactionsFixture,
  lbtcPendingTransfersFixture,
  lbtcUnconfirmedPageFixture,
  seedLightningUnavailable,
  seedMergedActivity,
  seedWalletActivity,
} from '../fixtures'
import { HeldSheetContent } from './components/HeldSheetContent'

export default {} satisfies Meta

const route: Href = { pathname: '/activity', params: { assetId: lbtcAssetIdFixture } }

/** The L-BTC page's account and asset, no transaction held for a dapp, Lightning not offered. */
function seedAsset(client: QueryClient) {
  seedSelection(client)
  seedHoldings(client)
  seedLightningUnavailable(client)
  client.setQueryData(walletQueries.heldTransactions(liquidScopeFixture).queryKey, [])
}

export const Default = appStory({
  route,
  cache: client => {
    seedAsset(client)
    seedWalletActivity(client)
  },
})

export const Loading = appStory({
  route,
  cache: client => {
    seedSelection(client)
    seedLightningUnavailable(client)
  },
})

export const Empty = appStory({
  route,
  cache: client => {
    seedAsset(client)
    seedWalletActivity(client, { page: emptyActivityPageFixture })
  },
})

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedAsset(client)
    client.setQueryData(walletQueries.pendingTransfers(liquidScopeFixture).queryKey, [])
    seedQueryError(
      client,
      walletQueries.activity(liquidScopeFixture, lbtcAssetIdFixture),
      new Error('The scan failed'),
    )
  },
})

function seedHeldTransaction(client: QueryClient) {
  seedAsset(client)
  client.setQueryData(
    walletQueries.heldTransactions(liquidScopeFixture).queryKey,
    lbtcHeldTransactionsFixture,
  )
  seedWalletActivity(client)
}

/** A transaction a dapp signed and did not send, listed first under "Pending". */
export const HeldTransaction = appStory({ route, cache: seedHeldTransaction })

/** The sheet a tap on the held transaction opens: what it locks, and "Release coins". */
export const HeldTransactionSheet = appStory({
  route,
  cache: seedHeldTransaction,
  overlay: (
    <PresentedSheet>
      <HeldSheetContent
        held={lbtcHeldTransactionsFixture[0]}
        scope={liquidScopeFixture}
        onReleased={() => {}}
      />
    </PresentedSheet>
  ),
})

/** A send from this app the scan does not list yet, and a scanned unconfirmed transaction. */
export const PendingTransfers = appStory({
  route,
  cache: client => {
    seedAsset(client)
    seedWalletActivity(client, {
      page: lbtcUnconfirmedPageFixture,
      pendingTransfers: lbtcPendingTransfersFixture,
    })
  },
})

/** Lightning on: the wallet's transactions merged with the node's payments and invoices. */
export const WithLightning = appStory({
  route,
  cache: client => {
    seedAsset(client)
    seedLightningOn(client)
    seedMergedActivity(client)
  },
})

/** Lightning on, its activity failed: the wallet's own rows under the failure. */
export const LightningLoadFailed = appStory({
  route,
  cache: client => {
    seedAsset(client)
    seedLightningOn(client)
    seedWalletActivity(client)
    seedQueryError(
      client,
      lightningQueries.activity(liquidScopeFixture, lbtcAssetIdFixture),
      new Error('Could not reach the Lightning service'),
    )
  },
})
