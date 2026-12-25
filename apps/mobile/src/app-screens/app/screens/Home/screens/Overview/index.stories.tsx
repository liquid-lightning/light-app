import type {
  AccountHoldings,
  Holding,
  HoldingsSourceState,
  LightningChannels,
  LightningStatus,
} from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { lightningQueries } from '@/api/modules/lightning'
import { walletQueries } from '@/api/modules/wallet'
import { RenameAccountSheet } from '@/app-screens/app/components/RenameAccountSheet'
import { assetChoicesStore } from '@/store/modules/asset-choices'
import { displayUnitStore } from '@/store/modules/display-unit'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { appStory } from '@/storybook/app-story'
import { activeOnStatusFixture, seedLightningOn } from '@/storybook/fixtures/lightning'
import { seedTokenNetworks } from '@/storybook/fixtures/token-networks'
import {
  accountGroupFixture,
  bitcoinSignetFixture,
  FIXTURE_NOW,
  holdingsFixture,
  lbtcAssetIdFixture,
  lbtcHoldingFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  listedHoldingFixture,
  manyAccountsFixture,
  sameTickerHoldingFixture,
  seedHoldings,
  seedSelection,
  selectionFixture,
  spentHoldingFixture,
  unlistedHoldingFixture,
  usdtHoldingFixture,
  withOtherTokensFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import {
  connectedDappsFixture,
  emptyActivityPageFixture,
  unscannedActivityPageFixture,
  lbtcPendingTransfersFixture,
  lbtcUnconfirmedPageFixture,
  lightningChannelsFixture,
  noLbtcChannelFixture,
  seedLightningUnavailable,
  seedMergedActivity,
  seedWalletActivity,
  severalLbtcChannelsFixture,
  withLbtcChannel,
} from '../fixtures'

export default {} satisfies Meta

const readySource: HoldingsSourceState = {
  state: 'ready',
  syncedAt: FIXTURE_NOW,
  isRefreshing: false,
  error: null,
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

/** Liquid's last sync failed over the amounts read an hour before. */
const liquidResyncFailedHoldings: AccountHoldings = {
  ...holdingsFixture,
  chains: holdingsFixture.chains.map(chain =>
    chain.family === 'liquid'
      ? {
          ...chain,
          sources: {
            onchain: {
              ...readySource,
              syncedAt: FIXTURE_NOW - 3_600_000,
              error: 'The waterfalls server did not answer',
            },
            lightning: null,
          },
        }
      : chain,
  ),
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

/**
 * Lightning on for Liquid, the node in `active` state (running by default) with `channels`. The
 * L-BTC slide draws the channel inside its gauge, its state on the pill above the amount.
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

/** Accounts of five recovery phrases in the account menu. */
export const FivePhrases = appStory({
  route: '/',
  cache: client => {
    seedWalletWithActivity(client)
    seedSelection(client, { accounts: manyAccountsFixture })
  },
})

const localRegtestFixture = {
  ...liquidTestnetFixture,
  id: `${liquidTestnetFixture.id}-local` as const,
  name: 'Local regtest',
}

/** Two Liquid test networks: their L-BTC are told apart by the network's name. */
export const TwoLiquidNetworks = appStory({
  route: '/',
  cache: client => {
    const scope = { ...liquidScopeFixture, chainId: localRegtestFixture.id }
    const holding = {
      ...lbtcHoldingFixture,
      assetId: lbtcAssetIdFixture.replace(liquidTestnetFixture.id, localRegtestFixture.id),
      chainId: localRegtestFixture.id,
    } as Holding

    seedWalletWithActivity(client)
    seedSelection(client, {
      chains: {
        chains: [liquidTestnetFixture, localRegtestFixture],
        isTest: true,
        selected: [liquidTestnetFixture.id, localRegtestFixture.id],
      },
    })
    client.setQueryData(lightningQueries.availability(scope).queryKey, {
      available: false,
      reason: 'no-service-for-chain',
    })
    client.setQueryData(
      walletQueries.holdings({
        ...selectionFixture,
        selected: [
          { chain: liquidTestnetFixture, scope: liquidScopeFixture },
          { chain: localRegtestFixture, scope },
        ],
      }).queryKey,
      {
        ...holdingsFixture,
        chains: [liquidTestnetFixture, localRegtestFixture].map(chain => ({
          chainId: chain.id,
          family: 'liquid' as const,
          sources: { onchain: readySource, lightning: null },
        })),
        assets: [lbtcHoldingFixture, holding],
      },
    )
  },
})

/** One token on eight networks: one slide with the total, what a payment can use in one network. */
export const SeveralNetworks = appStory({ route: '/', cache: client => seedTokenNetworks(client) })

/** One of them turned off in Settings: its money is not in the total. */
export const SeveralNetworksOneOff = appStory({
  route: '/',
  cache: client => seedTokenNetworks(client, { off: ['Ethereum'] }),
})

/** One of them still syncs: the total of the others, and whose is missing. */
export const SeveralNetworksOneSyncing = appStory({
  route: '/',
  cache: client => seedTokenNetworks(client, { unread: { Solana: 'loading' } }),
})

/** One of them could not be read. */
export const SeveralNetworksOneFailed = appStory({
  route: '/',
  cache: client => seedTokenNetworks(client, { unread: { Solana: 'error' } }),
})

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

/** Amounts from an hour ago stay shown while their network's sync fails. */
export const NetworkResyncFailed = appStory({
  route: '/',
  cache: client => seedWallet(client, liquidResyncFailedHoldings),
})

/**
 * A registry token on Home with the known ones; a copy of USDt's ticker and an unlisted token
 * counted beside the asset, listed under "Other tokens".
 */
export const OtherTokens = appStory({
  route: '/',
  cache: client => seedWallet(client, withOtherTokensFixture),
  device: () => assetChoicesStore.useStore.setState({ choices: {}, seenIds: [] }),
})

/** USDt spent to the last unit and the registry token hidden: both only in the asset list. */
export const SpentAndHiddenTokens = appStory({
  route: '/',
  cache: client => {
    seedWallet(client, {
      ...withOtherTokensFixture,
      assets:
        withOtherTokensFixture.assets?.map(holding =>
          holding.assetId === spentHoldingFixture.assetId ? spentHoldingFixture : holding,
        ) ?? null,
    })
    seedWalletActivity(client)
  },
  device: () =>
    assetChoicesStore.useStore.setState({
      choices: { [listedHoldingFixture.assetId]: 'hidden' },
      seenIds: [sameTickerHoldingFixture.assetId, unlistedHoldingFixture.assetId],
    }),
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

/** The amounts are from before the unlock, the first sync since is still reading the activity. */
export const ActivitySyncing = appStory({
  route: '/',
  cache: client => {
    seedWallet(client)
    seedWalletActivity(client, { page: unscannedActivityPageFixture })
  },
})

/** As above, and that sync failed: the wallet retries, the card offers to. */
export const ActivitySyncFailed = appStory({
  route: '/',
  cache: client => {
    seedWallet(client, liquidResyncFailedHoldings)
    seedWalletActivity(client, { page: unscannedActivityPageFixture })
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

/** The node runs, one active L-BTC channel: what it can send solid, what it can receive dotted. */
export const LightningChannelActive = appStory({
  route: '/',
  cache: client => seedLightning(client),
})

/** Settings › Display unit in sats: the gauge, its legend and every row read sats. */
export const LightningInSats = appStory({
  route: '/',
  cache: client => seedLightning(client),
  device: () => displayUnitStore.useStore.setState({ unit: 'sat' }),
})

/** Amounts hidden: neither ring splits, stars in the legend; the pill still names the state. */
export const LightningAmountsHidden = appStory({
  route: '/',
  cache: client => seedLightning(client),
  device: () => hiddenAmountsStore.useStore.setState({ isHidden: true }),
})

/** Opening: what it will send dotted in the waiting tone, the wait in the legend. */
export const LightningChannelOpening = appStory({
  route: '/',
  cache: client =>
    seedLightning(client, activeOnStatusFixture, withLbtcChannel({ state: 'opening' })),
})

/** The channel's peer is offline: the last figures faded, "Offline" in the alarm tone. */
export const LightningPeerOffline = appStory({
  route: '/',
  cache: client =>
    seedLightning(client, activeOnStatusFixture, withLbtcChannel({ peerConnected: false })),
})

/** Closing: the empty track and where the money goes. */
export const LightningChannelClosing = appStory({
  route: '/',
  cache: client =>
    seedLightning(client, activeOnStatusFixture, withLbtcChannel({ state: 'closing' })),
})

const seedNoLbtcChannel = (client: QueryClient) =>
  seedLightning(client, activeOnStatusFixture, noLbtcChannelFixture)

const seedSeveralLbtcChannels = (client: QueryClient) =>
  seedLightning(client, activeOnStatusFixture, severalLbtcChannelsFixture)

/** One L-BTC channel on its way out, another opening: the pill speaks for the opening one. */
const seedLbtcChannelsNoneWorking = (client: QueryClient) =>
  seedLightning(client, activeOnStatusFixture, {
    ...lightningChannelsFixture,
    open: [
      ...withLbtcChannel({ state: 'closing' }).open,
      { ...lbtcChannelFixture, id: 'channel-lbtc-2', state: 'opening' },
    ],
  })

/** No live L-BTC channel: the empty track and the way to open one. */
export const LightningNoChannel = appStory({ route: '/', cache: seedNoLbtcChannel })

/** A working L-BTC channel and an opening one: the working one speaks for the asset. */
export const LightningSeveralChannels = appStory({ route: '/', cache: seedSeveralLbtcChannels })

/** Two L-BTC channels, neither working: the pill shows the one furthest along. */
export const LightningChannelsNoneWorking = appStory({
  route: '/',
  cache: seedLbtcChannelsNoneWorking,
})

/** The node's channels are still being read: the pill claims no state yet, a skeleton line. */
export const LightningChannelsLoading = appStory({
  route: '/',
  cache: client => {
    seedLightning(client)
    client.removeQueries({ queryKey: lightningQueries.channels(liquidScopeFixture).queryKey })
  },
})

/** The node's channels could not be read: "Unavailable". */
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

/** The first active read still runs: "Connecting". */
export const NodeConnecting = appStory({ route: '/', cache: seedLightningWithoutNode })

/** "Starting": the node starts. */
export const NodeStarting = appStory({
  route: '/',
  cache: client => seedLightning(client, { state: 'starting', since: Date.now() }),
})

export const NodeWaking = appStory({
  route: '/',
  cache: client => seedLightning(client, { state: 'waking', since: Date.now() }),
})

/** "Idle": the node sleeps until Lightning is used. */
export const NodeIdle = appStory({
  route: '/',
  cache: client => seedLightning(client, { custody: 'service', state: 'asleep' }),
})

/** "Offline": the node failed. */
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

/** "Rename account" from the account menu: the name field holds the current name. */
export const RenameAccount = appStory({
  route: '/',
  cache: seedWalletWithActivity,
  overlay: <OpenRenameAccountSheet />,
})

function OpenRenameAccountSheet() {
  const [isOpen, setIsOpen] = useState(true)

  return (
    <RenameAccountSheet
      accountGroupId={accountGroupFixture.id}
      name={accountGroupFixture.name}
      isOpen={isOpen}
      onOpenChange={setIsOpen}
    />
  )
}
