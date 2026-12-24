import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { seedSelection } from '@/storybook/fixtures/wallet'

export default {} satisfies Meta

export const Liquid = appStory({
  route: { pathname: '/settings/networks/add', params: { family: 'liquid' } },
  cache: seedSelection,
})

export const Bitcoin = appStory({
  route: { pathname: '/settings/networks/add', params: { family: 'bitcoin' } },
  cache: seedSelection,
})
