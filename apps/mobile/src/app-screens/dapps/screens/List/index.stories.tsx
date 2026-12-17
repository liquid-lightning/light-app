import type { Meta } from '@storybook/react-native'

import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import { seedSelection } from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import { otherAccountDappFixture, seedDappSessions } from '../fixtures'

export default {} satisfies Meta

export const Default = appStory({
  route: '/dapps',
  cache: client => {
    seedSelection(client)
    seedDappSessions(client)
  },
})

export const Loading = appStory({ route: '/dapps', cache: seedSelection })

export const LoadFailed = appStory({
  route: '/dapps',
  cache: client => {
    seedSelection(client)
    seedQueryError(client, walletQueries.dappSessions(), new Error('The wallet is locked'))
  },
})

/** Dapps are connected, but only to the other account. */
export const Empty = appStory({
  route: '/dapps',
  cache: client => {
    seedSelection(client)
    seedDappSessions(client, [otherAccountDappFixture])
  },
})
