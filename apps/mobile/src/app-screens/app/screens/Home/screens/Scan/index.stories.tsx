import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { seedHoldings, seedSelection } from '@/storybook/fixtures/wallet'

import { seedLightningUnavailable } from '../fixtures'

export default {} satisfies Meta

/** The scanner, or the camera's permission state in its place, with Paste under either. */
export const Default = appStory({
  route: '/scan',
  cache: client => {
    seedSelection(client)
    seedHoldings(client)
    seedLightningUnavailable(client)
  },
})
