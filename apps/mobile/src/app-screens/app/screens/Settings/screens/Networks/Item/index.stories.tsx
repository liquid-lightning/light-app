import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import {
  bitcoinSignetFixture,
  liquidTestnetFixture,
  seedSelection,
} from '@/storybook/fixtures/wallet'

import { localRegtestFixture, testShownFixture } from '../fixtures'

export default {} satisfies Meta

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
  route: { pathname: '/settings/networks/[chainId]', params: { chainId: localRegtestFixture.id } },
  cache: client => seedSelection(client, { chains: testShownFixture }),
})
