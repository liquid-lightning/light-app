import type { Meta } from '@storybook/react-native'
import type { Href } from 'expo-router'

import { appStory } from '@/storybook/app-story'
import { liquidTestnetFixture } from '@/storybook/fixtures/wallet'

import { seedNodeRunning } from '../fixtures'

export default {} satisfies Meta

const route: Href = {
  pathname: '/lightning/[chainId]/advanced',
  params: { chainId: liquidTestnetFixture.id },
}

/** A test network: the Faucet entry is listed. */
export const Default = appStory({ route, cache: client => seedNodeRunning(client) })

/** A main network: no Faucet entry. */
export const MainNetwork = appStory({
  route,
  cache: client =>
    seedNodeRunning(client, { availability: { available: true, isTestNetwork: false } }),
})
