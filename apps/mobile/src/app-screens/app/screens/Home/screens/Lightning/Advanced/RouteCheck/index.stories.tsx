import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { liquidTestnetFixture } from '@/storybook/fixtures/wallet'

import { seedNodeRunning } from '../fixtures'

export default {} satisfies Meta

/** The empty form. */
export const Default = appStory({
  route: {
    pathname: '/lightning/[chainId]/advanced/route-check',
    params: { chainId: liquidTestnetFixture.id },
  },
  cache: client => seedNodeRunning(client),
})
