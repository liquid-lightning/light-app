import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { seedSelection } from '@/storybook/fixtures/wallet'

export default {} satisfies Meta

export const Default = appStory({ route: '/settings/networks', cache: seedSelection })
