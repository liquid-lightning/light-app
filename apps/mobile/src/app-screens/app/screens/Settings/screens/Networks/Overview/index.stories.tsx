import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { liquidTestnetFixture, seedSelection } from '@/storybook/fixtures/wallet'

import { mainShownFixture, testShownFixture } from '../fixtures'

export default {} satisfies Meta

const route = '/settings/networks'

export const Mainnet = appStory({
  route,
  cache: client => seedSelection(client, { chains: mainShownFixture }),
})

/** The test networks, each turned on or off for Home. */
export const Testnet = appStory({
  route,
  cache: client => seedSelection(client, { chains: testShownFixture }),
})

/** The last one shown stays on. */
export const OneTestnet = appStory({
  route,
  cache: client =>
    seedSelection(client, { chains: { ...testShownFixture, selected: [liquidTestnetFixture.id] } }),
})
