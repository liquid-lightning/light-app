import type { Meta } from '@storybook/react-native'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import { seedNodeRunning } from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  lbtcAssetIdFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

export default {} satisfies Meta

const routeOf = (assetId: string): Href => ({
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/node-wallet/receive',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id, assetId },
})

const nativeAddress = 'tex1qf7r9k2m4n6p8q0s2t4v6w8y0z2a4c6e8g0h2j4'
const assetAddress =
  'tlq1qqv4n7x9c2e5r8t1y4u7i0o3p6a9s2d5f8g1h4j7k0l3z6x9c2v5b8n1m4q7w0e3r6t9y2u5i8o1p4a7s0d3f6g9h2j5k8l1z4'

/** The native asset's address on the node's Lightning wallet. */
export const Default = appStory({
  route: routeOf(lbtcAssetIdFixture),
  cache: client => {
    seedNodeRunning(client)
    client.setQueryData(
      lightningQueries.nodeReceiveAddress(liquidScopeFixture, lbtcAssetIdFixture).queryKey,
      nativeAddress,
    )
  },
})

/** An issued asset's address on the node's asset wallet. */
export const IssuedAsset = appStory({
  route: routeOf(usdtAssetIdFixture),
  cache: client => {
    seedNodeRunning(client)
    client.setQueryData(
      lightningQueries.nodeReceiveAddress(liquidScopeFixture, usdtAssetIdFixture).queryKey,
      assetAddress,
    )
  },
})

export const Loading = appStory({
  route: routeOf(lbtcAssetIdFixture),
  cache: client => seedNodeRunning(client),
})

export const LoadFailed = appStory({
  route: routeOf(lbtcAssetIdFixture),
  cache: client => {
    seedNodeRunning(client)
    seedQueryError(
      client,
      lightningQueries.nodeReceiveAddress(liquidScopeFixture, lbtcAssetIdFixture),
      new Error('The node is unreachable'),
    )
  },
})
