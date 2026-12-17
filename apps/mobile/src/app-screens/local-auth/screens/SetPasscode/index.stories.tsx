import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'

export default {} satisfies Meta

/** The first entry, on a fresh install (no biometrics): an empty passcode and the number pad. */
export const Default = appStory({ route: '/set-passcode' })
