import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { seedSelection } from '@/storybook/fixtures/wallet'

export default {} satisfies Meta

/** No family in the URL: the family picker. */
export const FamilyPicker = appStory({ route: '/settings/networks/add', cache: seedSelection })

export const Liquid = appStory({
  route: { pathname: '/settings/networks/add', params: { family: 'liquid' } },
  cache: seedSelection,
})

export const Bitcoin = appStory({
  route: { pathname: '/settings/networks/add', params: { family: 'bitcoin' } },
  cache: seedSelection,
})
