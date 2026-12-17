import { TrueSheet } from '@lodev09/react-native-true-sheet'
import type { Preview } from '@storybook/react-native'

import { Config } from '@/config'
import { resetDeviceState } from '@/storybook/app-story'

const preview: Preview = {
  beforeEach: async () => {
    // A sheet is presented natively, above the app: one the previous story left open
    // outlives that story's app, so it is closed first.
    await TrueSheet.dismissAll(false)
    // Each story starts from a fresh install's device state, then sets its own.
    resetDeviceState()
  },
  parameters: {
    // A story is the whole app: it takes the screen and its own safe-area insets.
    layout: 'fullscreen',
    noSafeArea: true,
    // Storybook's bottom bar starts hidden, so a screen shows (and is captured) as on the
    // device; its fullscreen button brings the bar back.
    storybookUIVisibility: 'hidden',
    // The screenshot run (`bun run storybook:capture`) also drops that button.
    hideFullScreenButton: Config.STORYBOOK_CAPTURE === true,
  },
}

export default preview
