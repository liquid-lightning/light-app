import { BITCOIN_MAINNET_CHAIN_ID, LIQUID_MAINNET_CHAIN_ID } from '@repo/wallet-rpc'
import type { Meta } from '@storybook/react-native'

import { walletQueries } from '@/api/modules/wallet'
import { appStory } from '@/storybook/app-story'
import {
  accountGroupFixture,
  liquidTestnetFixture,
  seedSelection,
} from '@/storybook/fixtures/wallet'

import { mainShownFixture, testShownFixture } from '../fixtures'

export default {} satisfies Meta

const route = '/settings/networks'

export const Mainnet = appStory({
  route,
  cache: client => seedSelection(client, { chains: mainShownFixture }),
})

/** Main networks too are turned on and off: what one turned off holds is not counted on Home. */
export const MainnetOneOff = appStory({
  route,
  cache: client => {
    seedSelection(client, {
      chains: { ...mainShownFixture, selected: [LIQUID_MAINNET_CHAIN_ID] },
    })
    client.setQueryData(
      walletQueries.heldCount({
        accountGroupId: accountGroupFixture.id,
        chainId: BITCOIN_MAINNET_CHAIN_ID,
      }).queryKey,
      1,
    )
  },
})

/** The test networks, each turned on or off for Home. */
export const Testnet = appStory({
  route,
  cache: client => seedSelection(client, { chains: testShownFixture }),
})

/** The last one shown stays on. */
export const OneTestnet = appStory({
  route,
  cache: client =>
    seedSelection(client, { chains: { ...testShownFixture, selected: [liquidTestnetFixture.id] } }),
})
