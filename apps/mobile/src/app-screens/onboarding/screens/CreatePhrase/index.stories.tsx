import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'

export default {} satisfies Meta

/** A fresh phrase, hidden until shown. */
export const Default = appStory({ route: '/onboarding/create' })
