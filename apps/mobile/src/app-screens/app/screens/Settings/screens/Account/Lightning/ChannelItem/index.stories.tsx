import { LightningError, type LightningChannel } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  seedSelection,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import {
  channelsFixture,
  closingLbtcChannelFixture,
  normalLbtcChannelFixture,
  normalUsdtChannelFixture,
  openingLbtcChannelFixture,
} from '../fixtures'

export default {} satisfies Meta

function routeOf(channel: LightningChannel): Href {
  return {
    pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/channels/[channelId]',
    params: {
      accountGroupId: accountGroupFixture.id,
      chainId: liquidTestnetFixture.id,
      channelId: channel.id,
    },
  }
}

function seedNode(client: QueryClient) {
  seedSelection(client)
  seedLightningOn(client)
}

/** The details of `channel`, one of the node's channels. */
function channelStory(channel: LightningChannel) {
  return appStory({
    route: routeOf(channel),
    cache: client => {
      seedNode(client)
      client.setQueryData(lightningQueries.channels(liquidScopeFixture).queryKey, channelsFixture)
    },
  })
}

export const Default = channelStory(normalLbtcChannelFixture)

/** An issued-asset channel: its asset shows by id. */
export const IssuedAsset = channelStory(normalUsdtChannelFixture)

export const Opening = channelStory(openingLbtcChannelFixture)

/** Closing already: no close button. */
export const Closing = channelStory(closingLbtcChannelFixture)

export const Loading = appStory({ route: routeOf(normalLbtcChannelFixture), cache: seedNode })

export const LoadFailed = appStory({
  route: routeOf(normalLbtcChannelFixture),
  cache: client => {
    seedNode(client)
    seedQueryError(
      client,
      lightningQueries.channels(liquidScopeFixture),
      new LightningError('unavailable', 'The node did not answer'),
    )
  },
})
