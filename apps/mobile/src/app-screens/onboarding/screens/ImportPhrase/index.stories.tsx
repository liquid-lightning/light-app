import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'

export default {} satisfies Meta

/** An empty phrase: Clear and Continue start disabled. */
export const Default = appStory({ route: '/onboarding/import' })
