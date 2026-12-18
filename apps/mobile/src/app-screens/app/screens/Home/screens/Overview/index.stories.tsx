import type {
  AccountHoldings,
  HoldingsSourceState,
  LightningChannels,
  LightningStatus,
} from '@repo/wallet-core'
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

const [lbtcChannelFixture] = lightningChannelsFixture.open

/** The node's channels with the L-BTC one in `state` instead. */
function withLbtcChannel(state: 'opening' | 'closing'): LightningChannels {
  return {
    ...lightningChannelsFixture,
    open: lightningChannelsFixture.open.map(channel =>
      channel.assetId === lbtcAssetIdFixture ? { ...channel, state } : channel,
    ),
  }
}

/**
 * Lightning on for Liquid, the node in `active` state (running by default) with `channels`. The
 * L-BTC slide shows the asset's Lightning chip; tapping it opens the sheet with its section.
 */
function seedLightning(
  client: QueryClient,
  active: LightningStatus = activeOnStatusFixture,
  channels: LightningChannels = lightningChannelsFixture,
) {
  seedWallet(client)
  seedLightningOn(client, { active })
  seedMergedActivity(client)
  client.setQueryData(lightningQueries.channels(liquidScopeFixture).queryKey, channels)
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

/** The node runs, one active L-BTC channel: the sheet closes it in place. */
export const LightningChannelActive = appStory({
  route: '/',
  cache: client => seedLightning(client),
})

/** The sheet's Lightning amounts in L-BTC rather than sat. */
export const LightningChannelActiveInBtc = appStory({
  route: '/',
  cache: client => seedLightning(client),
  device: () => lightningDisplayUnitStore.useStore.setState({ unit: 'btc' }),
})

export const LightningChannelOpening = appStory({
  route: '/',
  cache: client => seedLightning(client, activeOnStatusFixture, withLbtcChannel('opening')),
})

/** Closing: still live, so neither opened again nor closed again. */
export const LightningChannelClosing = appStory({
  route: '/',
  cache: client => seedLightning(client, activeOnStatusFixture, withLbtcChannel('closing')),
})

/** No live L-BTC channel: the sheet offers to open one. */
export const LightningNoChannel = appStory({
  route: '/',
  cache: client =>
    seedLightning(client, activeOnStatusFixture, {
      ...lightningChannelsFixture,
      open: lightningChannelsFixture.open.filter(channel => channel.assetId !== lbtcAssetIdFixture),
    }),
})

/** Two live L-BTC channels: the sheet leads to the account's Lightning to manage them. */
export const LightningSeveralChannels = appStory({
  route: '/',
  cache: client =>
    seedLightning(client, activeOnStatusFixture, {
      ...lightningChannelsFixture,
      open: [
        ...lightningChannelsFixture.open,
        { ...lbtcChannelFixture, id: 'channel-lbtc-2', state: 'opening' },
      ],
    }),
})

/** The node's channels could not be read: no chip on the slide, a retry in the sheet. */
export const LightningChannelsLoadFailed = appStory({
  route: '/',
  cache: client => {
    seedLightning(client)
    client.removeQueries({ queryKey: lightningQueries.channels(liquidScopeFixture).queryKey })
    seedQueryError(
      client,
      lightningQueries.channels(liquidScopeFixture),
      new Error('Could not reach the Lightning service'),
    )
  },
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
