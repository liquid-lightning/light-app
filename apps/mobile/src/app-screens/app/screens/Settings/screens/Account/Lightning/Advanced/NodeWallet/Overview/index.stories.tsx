import type { Meta } from '@storybook/react-native'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { lightningDisplayUnitStore } from '@/store/modules/lightning-display-unit'
import { appStory } from '@/storybook/app-story'
import {
  accountGroupFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import { seedNodeRunning } from '../../fixtures'

export default {} satisfies Meta

const route: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/node-wallet',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
}

export const Default = appStory({ route, cache: client => seedNodeRunning(client) })

/** The native asset in whole coins (Settings › Display unit). */
export const BtcUnit = appStory({
  route,
  cache: client => seedNodeRunning(client),
  device: () => lightningDisplayUnitStore.useStore.setState({ unit: 'btc' }),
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
