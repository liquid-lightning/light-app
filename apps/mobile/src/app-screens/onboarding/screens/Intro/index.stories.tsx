import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'

export default {} satisfies Meta

export const Default = appStory({ route: '/onboarding' })
