import type { Meta } from '@storybook/react-native'

import { walletConnectStore } from '@/store/modules/walletconnect'
import { appStory } from '@/storybook/app-story'

export default {} satisfies Meta

const PAIRING_URI =
  'wc:7f6e504bfad60b485450578e05678ed3e8e8c4751d3c6160be17160d63ec90f9@2?relay-protocol=irn&symKey=587d5484ce2a2a6ee3ba1962fdd7e8588e06200c46823bd18fbd67def96ad303'

function walletConnectReady() {
  walletConnectStore.useStore.setState({ status: 'ready' })
}

/** Opened from Home: the scanner (or the camera's permission state) and an empty link field. */
export const Default = appStory({ route: '/connect-dapp', device: walletConnectReady })

/** Opened by a WalletConnect deep link, whose pairing is under way. */
export const Connecting = appStory({
  route: { pathname: '/connect-dapp', params: { uri: PAIRING_URI } },
  device: () =>
    walletConnectStore.useStore.setState({
      status: 'ready',
      pairing: { state: 'pending', uri: PAIRING_URI },
    }),
})

export const PairingFailed = appStory({
  route: { pathname: '/connect-dapp', params: { uri: PAIRING_URI } },
  device: () =>
    walletConnectStore.useStore.setState({
      status: 'ready',
      pairing: {
        state: 'failed',
        uri: PAIRING_URI,
        error: new Error('Pairing expired'),
      },
    }),
})

/** Opened by a deep link that is not a WalletConnect URI. */
export const LinkedInvalid = appStory({
  route: { pathname: '/connect-dapp', params: { uri: 'https://swap.example.com/connect' } },
  device: walletConnectReady,
})

export const Starting = appStory({
  route: '/connect-dapp',
  device: () => walletConnectStore.useStore.setState({ status: 'starting' }),
})

export const StartFailed = appStory({
  route: '/connect-dapp',
  device: () => walletConnectStore.useStore.setState({ status: 'failed' }),
})

/** A build without a WalletConnect project id. */
export const Unconfigured = appStory({ route: '/connect-dapp' })
