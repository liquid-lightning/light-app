import type { AccountHoldings, HoldingsSourceState, LightningStatus } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import { walletQueries } from '@/api/modules/wallet'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { lightningDisplayUnitStore } from '@/store/modules/lightning-display-unit'
import { appStory } from '@/storybook/app-story'
import { activeOnStatusFixture, seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  bitcoinSignetFixture,
  FIXTURE_NOW,
  holdingsFixture,
  lbtcAssetIdFixture,
  lbtcHoldingFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  seedHoldings,
  seedSelection,
  selectionFixture,
  usdtHoldingFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import {
  connectedDappsFixture,
  emptyActivityPageFixture,
  lbtcPendingTransfersFixture,
  lbtcUnconfirmedPageFixture,
  lightningChannelsFixture,
  seedLightningUnavailable,
  seedMergedActivity,
  seedWalletActivity,
} from '../fixtures'

export default {} satisfies Meta

const readySource: HoldingsSourceState = {
  state: 'ready',
  syncedAt: FIXTURE_NOW,
  isRefreshing: false,
}

/** Liquid read, Bitcoin's first sync still running. */
const bitcoinSyncingHoldings: AccountHoldings = {
  ...holdingsFixture,
  chains: [
    {
      chainId: liquidTestnetFixture.id,
      family: 'liquid',
      sources: { onchain: readySource, lightning: null },
    },
    {
      chainId: bitcoinSignetFixture.id,
      family: 'bitcoin',
      sources: { onchain: { state: 'loading' }, lightning: null },
    },
  ],
  assets: [lbtcHoldingFixture, usdtHoldingFixture],
}

/** Liquid read, Bitcoin's sync failed with nothing read before. */
const bitcoinFailedHoldings: AccountHoldings = {
  ...bitcoinSyncingHoldings,
  chains: [
    bitcoinSyncingHoldings.chains[0],
    {
      chainId: bitcoinSignetFixture.id,
      family: 'bitcoin',
      sources: {
        onchain: { state: 'error', error: 'The Esplora server did not answer' },
        lightning: null,
      },
    },
  ],
}

/** The account, its holdings and no connected dapp, Lightning not offered. */
function seedWallet(client: QueryClient, holdings: AccountHoldings = holdingsFixture) {
  seedSelection(client)
  seedHoldings(client, holdings)
  seedLightningUnavailable(client)
  client.setQueryData(walletQueries.dappSessions().queryKey, [])
}

/** The wallet with the L-BTC slide's activity. */
function seedWalletWithActivity(client: QueryClient) {
  seedWallet(client)
  seedWalletActivity(client)
}

/** Lightning on for Liquid, the node in `active` state (running by default). */
function seedLightning(client: QueryClient, active: LightningStatus = activeOnStatusFixture) {
  seedWallet(client)
  seedLightningOn(client, { active })
  seedMergedActivity(client)
  client.setQueryData(
    lightningQueries.channels(liquidScopeFixture).queryKey,
    lightningChannelsFixture,
  )
}

/** Lightning on for Liquid with no active read of the node landed yet. */
function seedLightningWithoutNode(client: QueryClient) {
  seedLightning(client)
  client.removeQueries({ queryKey: lightningQueries.status(liquidScopeFixture, 'active').queryKey })
}

export const Default = appStory({ route: '/', cache: seedWalletWithActivity })

export const Loading = appStory({
  route: '/',
  cache: client => {
    seedSelection(client)
    seedLightningUnavailable(client)
    client.setQueryData(walletQueries.dappSessions().queryKey, [])
  },
})

export const HoldingsLoadFailed = appStory({
  route: '/',
  cache: client => {
    seedSelection(client)
    seedLightningUnavailable(client)
    client.setQueryData(walletQueries.dappSessions().queryKey, [])
    seedQueryError(
      client,
      walletQueries.holdings(selectionFixture),
      new Error('The wallet is locked'),
    )
  },
})

export const NetworkSyncing = appStory({
  route: '/',
  cache: client => {
    seedWallet(client, bitcoinSyncingHoldings)
    seedWalletActivity(client)
  },
})

export const NetworkSyncFailed = appStory({
  route: '/',
  cache: client => {
    seedWallet(client, bitcoinFailedHoldings)
    seedWalletActivity(client)
  },
})

export const AmountsHidden = appStory({
  route: '/',
  cache: seedWalletWithActivity,
  device: () => hiddenAmountsStore.useStore.setState({ isHidden: true }),
})

export const ConnectedDapps = appStory({
  route: '/',
  cache: client => {
    seedWalletWithActivity(client)
    client.setQueryData(walletQueries.dappSessions().queryKey, connectedDappsFixture)
  },
})

export const ActivityPending = appStory({
  route: '/',
  cache: client => {
    seedWallet(client)
    seedWalletActivity(client, {
      page: lbtcUnconfirmedPageFixture,
      pendingTransfers: lbtcPendingTransfersFixture,
    })
  },
})

export const ActivityEmpty = appStory({
  route: '/',
  cache: client => {
    seedWallet(client)
    seedWalletActivity(client, { page: emptyActivityPageFixture })
  },
})

export const ActivityLoadFailed = appStory({
  route: '/',
  cache: client => {
    seedWallet(client)
    client.setQueryData(walletQueries.pendingTransfers(liquidScopeFixture).queryKey, [])
    seedQueryError(
      client,
      walletQueries.activity(liquidScopeFixture, lbtcAssetIdFixture),
      new Error('The scan failed'),
    )
  },
})

export const NodeRunning = appStory({ route: '/', cache: client => seedLightning(client) })

/** Lightning amounts in L-BTC rather than sat. */
export const NodeRunningInBtc = appStory({
  route: '/',
  cache: client => seedLightning(client),
  device: () => lightningDisplayUnitStore.useStore.setState({ unit: 'btc' }),
})

/** The first active read still runs: "Connecting…". */
export const NodeConnecting = appStory({ route: '/', cache: seedLightningWithoutNode })

export const NodeStarting = appStory({
  route: '/',
  cache: client => seedLightning(client, { state: 'starting', since: Date.now() }),
})

export const NodeWaking = appStory({
  route: '/',
  cache: client => seedLightning(client, { state: 'waking', since: Date.now() }),
})

export const NodeFailed = appStory({
  route: '/',
  cache: client => seedLightning(client, { state: 'failed', code: 'unreachable' }),
})

/** The active read itself failed: offline with the read's error. */
export const NodeUnreachable = appStory({
  route: '/',
  cache: client => {
    seedLightningWithoutNode(client)
    seedQueryError(
      client,
      lightningQueries.status(liquidScopeFixture, 'active'),
      new Error('Could not reach the Lightning service'),
    )
  },
})
