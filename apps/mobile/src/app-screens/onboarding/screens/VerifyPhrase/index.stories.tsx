import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'

export default {} satisfies Meta

/** Three random words of the layout's phrase to type back. */
export const Default = appStory({ route: '/onboarding/verify' })
