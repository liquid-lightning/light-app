import type {
  AccountHoldings,
  HoldingsSourceState,
  LightningChannels,
  LightningStatus,
} from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { lightningQueries } from '@/api/modules/lightning'
import type { ScopedChain } from '@/api/modules/wallet'
import { walletQueries } from '@/api/modules/wallet'
import { RenameAccountDialog } from '@/app-screens/app/components/RenameAccountDialog'
import { EntrySheetContent } from '@/app-screens/app/screens/Home/components/EntrySheetContent'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { lightningDisplayUnitStore } from '@/store/modules/lightning-display-unit'
import { appStory } from '@/storybook/app-story'
import { activeOnStatusFixture, seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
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
import { PresentedSheet } from '@/storybook/presented-sheet'
import { seedQueryError } from '@/storybook/query-cache'

import {
  connectedDappsFixture,
  emptyActivityPageFixture,
  lbtcActivityPageFixture,
  lbtcPendingTransfersFixture,
  lbtcUnconfirmedPageFixture,
  lightningChannelsFixture,
  seedLightningUnavailable,
  seedMergedActivity,
  seedWalletActivity,
} from '../fixtures'
import { AssetAboutContent } from './components/AssetAboutContent'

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

const seedNoLbtcChannel = (client: QueryClient) =>
  seedLightning(client, activeOnStatusFixture, {
    ...lightningChannelsFixture,
    open: lightningChannelsFixture.open.filter(channel => channel.assetId !== lbtcAssetIdFixture),
  })

const seedSeveralLbtcChannels = (client: QueryClient) =>
  seedLightning(client, activeOnStatusFixture, {
    ...lightningChannelsFixture,
    open: [
      ...lightningChannelsFixture.open,
      { ...lbtcChannelFixture, id: 'channel-lbtc-2', state: 'opening' },
    ],
  })

/** One L-BTC channel on its way out, another opening: the card speaks for the opening one. */
const seedLbtcChannelsNoneWorking = (client: QueryClient) =>
  seedLightning(client, activeOnStatusFixture, {
    ...lightningChannelsFixture,
    open: [
      ...withLbtcChannel('closing').open,
      { ...lbtcChannelFixture, id: 'channel-lbtc-2', state: 'opening' },
    ],
  })

/** The node runs and its channels are still being read. */
function seedChannelsLoading(client: QueryClient) {
  seedLightning(client)
  client.removeQueries({ queryKey: lightningQueries.channels(liquidScopeFixture).queryKey })
}

function seedChannelsLoadFailed(client: QueryClient) {
  seedLightning(client)
  client.removeQueries({ queryKey: lightningQueries.channels(liquidScopeFixture).queryKey })
  seedQueryError(
    client,
    lightningQueries.channels(liquidScopeFixture),
    new Error('Could not reach the Lightning service'),
  )
}

const seedNodeStarting = (client: QueryClient) =>
  seedLightning(client, { state: 'starting', since: Date.now() })

const seedNodeFailed = (client: QueryClient) =>
  seedLightning(client, { state: 'failed', code: 'unreachable' })

/** No live L-BTC channel: the sheet offers to open one. */
export const LightningNoChannel = appStory({ route: '/', cache: seedNoLbtcChannel })

/** Two live L-BTC channels: the sheet leads to the account's Lightning to manage them. */
export const LightningSeveralChannels = appStory({ route: '/', cache: seedSeveralLbtcChannels })

/** Two L-BTC channels, neither working: the card shows the one furthest along. */
export const LightningChannelsNoneWorking = appStory({
  route: '/',
  cache: seedLbtcChannelsNoneWorking,
})

/** The node's channels are still being read: the card claims no state yet. */
export const LightningChannelsLoading = appStory({ route: '/', cache: seedChannelsLoading })

/** The node's channels could not be read: "Unavailable" on the card, a retry in the sheet. */
export const LightningChannelsLoadFailed = appStory({ route: '/', cache: seedChannelsLoadFailed })

/** The first active read still runs: "Connecting…". */
export const NodeConnecting = appStory({ route: '/', cache: seedLightningWithoutNode })

export const NodeStarting = appStory({ route: '/', cache: seedNodeStarting })

export const NodeWaking = appStory({
  route: '/',
  cache: client => seedLightning(client, { state: 'waking', since: Date.now() }),
})

export const NodeFailed = appStory({ route: '/', cache: seedNodeFailed })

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

const liquidChainFixture: ScopedChain = { chain: liquidTestnetFixture, scope: liquidScopeFixture }

/** The sheet a tap on the L-BTC slide opens. */
const lbtcAssetSheet = (
  <PresentedSheet>
    <AssetAboutContent
      holding={lbtcHoldingFixture}
      scopedChain={liquidChainFixture}
      onLeave={async () => {}}
    />
  </PresentedSheet>
)

/** The L-BTC sheet: what the registry says about the asset, its ID and its explorer. */
export const AssetSheet = appStory({
  route: '/',
  cache: seedWalletWithActivity,
  overlay: lbtcAssetSheet,
})

/** The L-BTC sheet with its Lightning: the node's amounts, Top up, Withdraw and Close channel. */
export const AssetSheetChannelActive = appStory({
  route: '/',
  cache: client => seedLightning(client),
  overlay: lbtcAssetSheet,
})

/** The L-BTC sheet with no live channel: it offers to open one. */
export const AssetSheetNoChannel = appStory({
  route: '/',
  cache: seedNoLbtcChannel,
  overlay: lbtcAssetSheet,
})

/** The L-BTC sheet with two live channels: it leads to the account's Lightning to manage them. */
export const AssetSheetSeveralChannels = appStory({
  route: '/',
  cache: seedSeveralLbtcChannels,
  overlay: lbtcAssetSheet,
})

/** The L-BTC sheet when the node's channels could not be read: a retry. */
export const AssetSheetChannelsLoadFailed = appStory({
  route: '/',
  cache: seedChannelsLoadFailed,
  overlay: lbtcAssetSheet,
})

/** The L-BTC sheet while the node starts: a wait banner in its Lightning. */
export const AssetSheetNodeStarting = appStory({
  route: '/',
  cache: seedNodeStarting,
  overlay: lbtcAssetSheet,
})

/** The L-BTC sheet when the node failed: "Offline" with Reconnect. */
export const AssetSheetNodeFailed = appStory({
  route: '/',
  cache: seedNodeFailed,
  overlay: lbtcAssetSheet,
})

/** The sheet a tap on the newest activity row opens: an L-BTC receive. */
export const TransactionSheet = appStory({
  route: '/',
  cache: seedWalletWithActivity,
  overlay: (
    <PresentedSheet>
      <EntrySheetContent
        entry={lbtcActivityPageFixture.items[0]}
        scopedChain={liquidChainFixture}
        assetId={lbtcAssetIdFixture}
      />
    </PresentedSheet>
  ),
})

/** "Rename account" from the account menu: the name field holds the current name. */
export const RenameAccount = appStory({
  route: '/',
  cache: seedWalletWithActivity,
  overlay: <OpenRenameAccountDialog />,
})

function OpenRenameAccountDialog() {
  const [isOpen, setIsOpen] = useState(true)

  return (
    <RenameAccountDialog
      accountGroupId={accountGroupFixture.id}
      name={accountGroupFixture.name}
      isOpen={isOpen}
      onOpenChange={setIsOpen}
    />
  )
}
