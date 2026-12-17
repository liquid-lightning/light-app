import type { Meta } from '@storybook/react-native'
import { AuthenticationType } from 'expo-local-authentication'

import {
  BiometricStatuses,
  LocalAuthSetupRequests,
  localAuthStore,
} from '@/store/modules/local-auth'
import { appStory } from '@/storybook/app-story'

export default {} satisfies Meta

/** First run on a device with biometrics enrolled: the passcode is the alternative. */
function firstRun(biometricAuthTypes: AuthenticationType[]) {
  return () =>
    localAuthStore.useLocalAuthStore.setState({
      biometricStatus: BiometricStatuses.NotSet,
      biometricAuthTypes,
    })
}

export const FaceId = appStory({
  route: '/enable-biometrics',
  device: firstRun([AuthenticationType.FACIAL_RECOGNITION]),
})

export const Fingerprint = appStory({
  route: '/enable-biometrics',
  device: firstRun([AuthenticationType.FINGERPRINT]),
})

export const Iris = appStory({
  route: '/enable-biometrics',
  device: firstRun([AuthenticationType.IRIS]),
})

/** Asked for from Settings while a passcode guards the app: it can be cancelled. */
export const FromSettings = appStory({
  route: '/enable-biometrics',
  device: () => {
    const state = localAuthStore.useLocalAuthStore.getState()

    state.setBiometricStatus(BiometricStatuses.NotSet)
    state.setBiometricAuthTypes([AuthenticationType.FACIAL_RECOGNITION])
    // An enabled method unlocks the app, as it does once set up.
    state.setPasscodeEnabled()
    state.requestSetup(LocalAuthSetupRequests.Biometrics)
  },
})
