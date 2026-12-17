// The app's entry in a Storybook run (`bun run storybook`), in place of `index.ts`: the same
// setup before anything else loads, then Storybook as the root component.
import '@walletconnect/react-native-compat'
import '@/core/gpu/install'
import '../global.css'
import '@/core/crypto/install'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { registerRootComponent } from 'expo'
import Constants from 'expo-constants'

import { view } from './storybook.requires'

const StorybookUI = view.getStorybookUI({
  // Storybook's channel runs beside Metro (metro.config.js): the dev server's host reaches
  // it from a phone and a simulator alike.
  host: Constants.expoConfig?.hostUri?.split(':')[0],
  storage: {
    getItem: key => AsyncStorage.getItem(key),
    setItem: (key, value) => AsyncStorage.setItem(key, value),
  },
})

registerRootComponent(StorybookUI)
