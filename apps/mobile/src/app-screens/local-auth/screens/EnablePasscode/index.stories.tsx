import type { Meta } from '@storybook/react-native'

import { LocalAuthSetupRequests, localAuthStore } from '@/store/modules/local-auth'
import { appStory } from '@/storybook/app-story'

export default {} satisfies Meta

/** First run on a device without biometrics: a passcode is required, so no Cancel. */
export const Default = appStory({ route: '/enable-passcode' })

/** Asked for from Settings while biometrics guard the app: it can be cancelled. */
export const FromSettings = appStory({
  route: '/enable-passcode',
  device: () => {
    const state = localAuthStore.useLocalAuthStore.getState()

    // An enabled method unlocks the app, as it does once set up.
    state.setBiometricsEnabled()
    state.requestSetup(LocalAuthSetupRequests.Passcode)
  },
})
