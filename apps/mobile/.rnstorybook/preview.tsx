import type { Preview } from '@storybook/react-native'

import { resetDeviceState } from '@/storybook/app-story'

const preview: Preview = {
  // Each story starts from a fresh install's device state, then sets its own.
  beforeEach: resetDeviceState,
  parameters: {
    // A story is the whole app: it takes the screen and its own safe-area insets.
    layout: 'fullscreen',
    noSafeArea: true,
  },
}

export default preview
