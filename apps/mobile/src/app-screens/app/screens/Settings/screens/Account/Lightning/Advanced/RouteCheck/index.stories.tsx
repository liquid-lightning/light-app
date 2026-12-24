import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { seedNodeRunning } from '@/storybook/fixtures/lightning'
import { accountGroupFixture, liquidTestnetFixture } from '@/storybook/fixtures/wallet'

export default {} satisfies Meta

/** The empty form. */
export const Default = appStory({
  route: {
    pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/route-check',
    params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
  },
  cache: client => seedNodeRunning(client),
})
