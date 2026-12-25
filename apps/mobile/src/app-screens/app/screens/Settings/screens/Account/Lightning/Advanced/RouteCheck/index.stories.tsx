import type { RouteCheck } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { Href } from 'expo-router'

import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import { nodeInfoFixture, seedNodeRunning } from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
} from '@/storybook/fixtures/wallet'
import { seedMutation } from '@/storybook/query-cache'

export default {} satisfies Meta

const route: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/route-check',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
}

/** One part over one hop. */
const foundFixture: RouteCheck = {
  probabilityPpm: 902_000,
  routes: [
    {
      amount: '25000000',
      finalCltv: 18,
      path: [{ shortChannelIdDir: '1843210x12x0/1', nodeId: null, amount: '25000000', delay: 18 }],
      probabilityPpm: 902_000,
    },
  ],
}

/** From the node to reach to the route found. */
export const Default = appStory({
  route,
  cache: client => {
    seedNodeRunning(client)
    client.setQueryData(lightningQueries.node(liquidScopeFixture).queryKey, nodeInfoFixture)
    seedMutation(
      client,
      lightningMutations.routeCheck(liquidScopeFixture),
      async () => foundFixture,
    )
  },
})
