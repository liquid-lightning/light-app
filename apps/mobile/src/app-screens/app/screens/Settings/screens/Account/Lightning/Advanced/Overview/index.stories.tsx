import type { Meta } from '@storybook/react-native'
import type { Href } from 'expo-router'

import { appStory } from '@/storybook/app-story'
import { seedNodeRunning } from '@/storybook/fixtures/lightning'
import { accountGroupFixture, liquidTestnetFixture } from '@/storybook/fixtures/wallet'

export default {} satisfies Meta

const route: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
}

/** A test network: the Faucet entry is listed. */
export const Default = appStory({ route, cache: client => seedNodeRunning(client) })

/** A main network: no Faucet entry. */
export const MainNetwork = appStory({
  route,
  cache: client =>
    seedNodeRunning(client, { availability: { available: true, isTestNetwork: false } }),
})
