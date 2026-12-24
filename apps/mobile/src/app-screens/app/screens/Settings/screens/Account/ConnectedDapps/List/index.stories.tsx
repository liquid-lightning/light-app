import type { Meta } from '@storybook/react-native'
import type { Href } from 'expo-router'

import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import { accountGroupFixture, seedSelection } from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import { connectedDappsFixture } from '../../../fixtures'

export default {} satisfies Meta

const listRoute: Href = {
  pathname: '/settings/account/[accountGroupId]/connected-dapps',
  params: { accountGroupId: accountGroupFixture.id },
}

export const Default = appStory({
  route: listRoute,
  cache: client => {
    seedSelection(client)
    client.setQueryData(walletQueries.dappSessions().queryKey, connectedDappsFixture)
  },
})

export const Empty = appStory({
  route: listRoute,
  cache: client => {
    seedSelection(client)
    client.setQueryData(walletQueries.dappSessions().queryKey, [])
  },
})

export const Loading = appStory({ route: listRoute, cache: seedSelection })

export const LoadFailed = appStory({
  route: listRoute,
  cache: client => {
    seedSelection(client)
    seedQueryError(client, walletQueries.dappSessions(), new Error('The wallet is locked'))
  },
})
