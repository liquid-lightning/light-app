import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { seedSelection } from '@/storybook/fixtures/wallet'

import { testShownFixture } from '../fixtures'

export default {} satisfies Meta

/** Every network, one of them added by the user. */
export const Default = appStory({
  route: '/settings/networks/all',
  cache: client => seedSelection(client, { chains: testShownFixture }),
})
