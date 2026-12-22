// The app's entry in a Storybook run (`bun run storybook`), in place of `index.ts`: the same
// setup before anything else loads, then Storybook as the root component.
import '@walletconnect/react-native-compat'
import '@/core/gpu/install'
import '../global.css'
import '@/core/crypto/install'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { registerRootComponent } from 'expo'
import Constants from 'expo-constants'
import type { ReactElement } from 'react'

import { Config } from '@/config'

import captureChannel from './capture-channel.json'
import { view } from './storybook.requires'

const isCapture = Config.STORYBOOK_CAPTURE === true

// The screenshot run (`bun run storybook:capture`) selects stories over the channel, so it
// shows the story alone. Storybook's own UI would otherwise take part of the screen on a
// wide window (1000pt and up, an iPad in landscape), where it ignores the hidden setting.
const StoryOnly = ({ children }: { children: ReactElement }) => children

const StorybookUI = view.getStorybookUI({
  CustomUIComponent: isCapture ? StoryOnly : undefined,
  // Storybook's channel runs beside Metro (metro.config.js): the dev server's host reaches
  // it from a phone and a simulator alike.
  host: Constants.expoConfig?.hostUri?.split(':')[0],
  // The screenshot run's channel is its own, apart from any other Storybook's.
  port: isCapture ? captureChannel.port : undefined,
  storage: {
    getItem: key => AsyncStorage.getItem(key),
    setItem: (key, value) => AsyncStorage.setItem(key, value),
  },
})

registerRootComponent(StorybookUI)
