import { LIQUID_NETWORK_KINDS, type ChainRecord, type ChainsState } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import {
  bitcoinSignetFixture,
  chainsFixture,
  liquidTestnetFixture,
  seedSelection,
} from '@/storybook/fixtures/wallet'

export default {} satisfies Meta

const customLiquidFixture: ChainRecord = {
  family: 'liquid',
  id: `bip122:${'ab'.repeat(16)}`,
  name: 'Local regtest',
  settings: {
    backend: { url: 'http://192.168.1.20:3000/api' },
    explorerUrl: 'http://192.168.1.20:5001/',
    network: LIQUID_NETWORK_KINDS.REGTEST,
  },
}

const chainsWithCustomFixture: ChainsState = {
  ...chainsFixture,
  chains: [...chainsFixture.chains, customLiquidFixture],
}

/** A built-in network: editable, not removable. */
export const BuiltInLiquid = appStory({
  route: { pathname: '/settings/networks/[chainId]', params: { chainId: liquidTestnetFixture.id } },
  cache: seedSelection,
})

export const BuiltInBitcoin = appStory({
  route: { pathname: '/settings/networks/[chainId]', params: { chainId: bitcoinSignetFixture.id } },
  cache: seedSelection,
})

/** A user-added network: it offers its removal. */
export const Custom = appStory({
  route: { pathname: '/settings/networks/[chainId]', params: { chainId: customLiquidFixture.id } },
  cache: client => seedSelection(client, { chains: chainsWithCustomFixture }),
})
