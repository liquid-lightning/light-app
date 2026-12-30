import type { LightningChannels, LightningOperation } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  liquidScopeFixture,
  liquidTestnetFixture,
  seedHoldings,
  seedSelection,
} from '@/storybook/fixtures/wallet'

import {
  closingLbtcChannelsFixture,
  closingOperationFixture,
  issuedClosingStoppedOperationFixture,
  issuedOpeningOperationFixture,
  lightningChannelsFixture,
  openingOperationFixture,
  stoppedOperationFixture,
  withLbtcChannel,
} from '../../fixtures'

export default {} satisfies Meta

const [lbtcChannelFixture] = lightningChannelsFixture.open

/** The page of `channelId` (a channel's id or an operation's), with `channels` and `operations`. */
const channelStory = (
  channelId: string,
  operations: LightningOperation[] = [],
  channels: LightningChannels = lightningChannelsFixture,
) =>
  appStory({
    route: {
      pathname: '/lightning/[chainId]/channel/[channelId]',
      params: { chainId: liquidTestnetFixture.id, channelId },
    },
    cache: client => {
      seedSelection(client)
      seedHoldings(client)
      seedLightningOn(client, { operations })
      client.setQueryData(lightningQueries.channels(liquidScopeFixture).queryKey, channels)
      client.setQueryData(
        lightningQueries.closeReview(liquidScopeFixture, lbtcChannelFixture.id).queryKey,
        { fee: '289000', withdrawFee: '261000', nativeTopUp: null },
      )
    },
  })

/** Working, opened from this app: its figures, its facts, Close. */
export const Default = channelStory(lbtcChannelFixture.id, [
  {
    ...openingOperationFixture,
    channelId: lbtcChannelFixture.id,
    status: 'done',
    steps: openingOperationFixture.steps.map(step => ({ ...step, status: 'done' })),
  },
])

export const PeerOffline = channelStory(
  lbtcChannelFixture.id,
  [],
  withLbtcChannel({ peerConnected: false }),
)

/** Its money still on its way to the node: the operation's steps are the page. */
export const Opening = channelStory(openingOperationFixture.id, [openingOperationFixture])

/** An issued asset's: the wallet sends the node its network fees, then the asset. */
export const OpeningIssuedAsset = channelStory(issuedOpeningOperationFixture.id, [
  issuedOpeningOperationFixture,
])

/** An issued asset's, closed: the network fees did not reach the node, its money is there. */
export const ClosingFeesFailed = channelStory(issuedClosingStoppedOperationFixture.id, [
  issuedClosingStoppedOperationFixture,
])

/** The service turned it down: what failed, where the money is, what to do. */
export const Stopped = channelStory(stoppedOperationFixture.id, [stoppedOperationFixture])

/** Closed, its money on its way to the wallet. */
export const Closing = channelStory(
  'channel-lbtc-3',
  [closingOperationFixture],
  closingLbtcChannelsFixture,
)
