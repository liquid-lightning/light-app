import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { accountGroupFixture, liquidTestnetFixture } from '@/storybook/fixtures/wallet'

import { seedNodeRunning } from '../fixtures'

export default {} satisfies Meta

/** The empty form: every parameter left to the node, each under "Add a parameter". */
export const Default = appStory({
  route: {
    pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/custom-invoice',
    params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
  },
  cache: client => seedNodeRunning(client),
})
