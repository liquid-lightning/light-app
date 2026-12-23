import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import { cameraDouble } from '@/storybook/doubles/react-native-vision-camera'
import {
  bitcoinScopeFixture,
  liquidScopeFixture,
  seedHoldings,
  seedSelection,
} from '@/storybook/fixtures/wallet'

import { seedLightningUnavailable } from '../fixtures'

export default {} satisfies Meta

function seedWallet(client: QueryClient) {
  seedSelection(client)
  seedHoldings(client)
  seedLightningUnavailable(client)
}

/** The camera with the frame to hold a code in. */
export const Default = appStory({ route: '/scan', cache: seedWallet })

const unreadableCode = 'https://example.com/menu'

/** A code of nothing the wallet knows: what it isn't, the camera still on. */
export const UnreadableCode = appStory({
  route: '/scan',
  cache: client => {
    seedWallet(client)
    for (const scope of [liquidScopeFixture, bitcoinScopeFixture]) {
      client.setQueryData(walletQueries.paymentInput(scope, unreadableCode).queryKey, {
        status: 'invalid',
      })
    }
  },
  device: () => cameraDouble.useStore.setState({ code: unreadableCode }),
})

const signetAddress = 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx'

/** A Bitcoin address in view of the scanner opened at `route`. */
const addressInView = (route: Href) =>
  appStory({
    route,
    cache: client => {
      seedWallet(client)
      client.setQueryData(walletQueries.paymentInput(liquidScopeFixture, signetAddress).queryKey, {
        status: 'invalid',
      })
      client.setQueryData(walletQueries.paymentInput(bitcoinScopeFixture, signetAddress).queryKey, {
        status: 'valid',
        request: { address: signetAddress, family: 'bitcoin', details: {} },
      })
    },
    device: () => cameraDouble.useStore.setState({ code: signetAddress }),
  })

/** On to how much BTC to send it: "Scan" in Home's header opens the scanner. */
export const AddressFromHome = addressInView('/')

/** The same with the scanner opened by a link, nothing under it. */
export const AddressFromLink = addressInView('/scan')

/** The camera was not asked for yet. */
export const AccessNotAsked = appStory({
  route: '/scan',
  cache: seedWallet,
  device: () => cameraDouble.useStore.setState({ access: 'askable' }),
})

/** The camera was refused: only the phone's settings turn it on. */
export const AccessRefused = appStory({
  route: '/scan',
  cache: seedWallet,
  device: () => cameraDouble.useStore.setState({ access: 'refused' }),
})
