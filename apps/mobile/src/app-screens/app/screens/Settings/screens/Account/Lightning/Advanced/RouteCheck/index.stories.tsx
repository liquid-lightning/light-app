import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { accountGroupFixture, liquidTestnetFixture } from '@/storybook/fixtures/wallet'

import { seedNodeRunning } from '../fixtures'

export default {} satisfies Meta

/** The empty form. */
export const Default = appStory({
  route: {
    pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/route-check',
    params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
  },
  cache: client => seedNodeRunning(client),
})
