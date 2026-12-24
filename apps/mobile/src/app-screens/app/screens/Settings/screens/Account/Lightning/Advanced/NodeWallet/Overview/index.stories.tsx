import type { Meta } from '@storybook/react-native'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { displayUnitStore } from '@/store/modules/display-unit'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { appStory } from '@/storybook/app-story'
import { seedNodeRunning } from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

export default {} satisfies Meta

const route: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/node-wallet',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
}

export const Default = appStory({ route, cache: client => seedNodeRunning(client) })

/** The native asset in sats (Settings › Display unit). */
export const SatUnit = appStory({
  route,
  cache: client => seedNodeRunning(client),
  device: () => displayUnitStore.useStore.setState({ unit: 'sat' }),
})

export const AmountsHidden = appStory({
  route,
  cache: client => seedNodeRunning(client),
  device: () => hiddenAmountsStore.useStore.setState({ isHidden: true }),
})

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedNodeRunning(client)
    const balances = lightningQueries.balances(liquidScopeFixture)
    client.removeQueries({ queryKey: balances.queryKey, exact: true })
    seedQueryError(client, balances, new Error('The node is unreachable'))
  },
})
