import type { Meta } from '@storybook/react-native'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import { passiveOnStatusFixture } from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  bitcoinScopeFixture,
  liquidScopeFixture,
  seedSelection,
} from '@/storybook/fixtures/wallet'

import {
  importedAccountGroupFixture,
  offStatusFixture,
  seedLiquidLightning,
  severalWalletsAccountsFixture,
  unavailableLightningFixture,
} from '../../fixtures'

export default {} satisfies Meta

const accountRoute: Href = {
  pathname: '/settings/account/[accountGroupId]',
  params: { accountGroupId: accountGroupFixture.id },
}

/** Lightning offered and off; another account of the wallet lets this one be removed. */
export const Default = appStory({
  route: accountRoute,
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: offStatusFixture })
  },
})

export const LightningOn = appStory({
  route: accountRoute,
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: passiveOnStatusFixture })
  },
})

/** No network offers Lightning: no Lightning row. */
export const LightningUnavailable = appStory({
  route: accountRoute,
  cache: client => {
    seedSelection(client)
    for (const scope of [liquidScopeFixture, bitcoinScopeFixture]) {
      client.setQueryData(
        lightningQueries.availability(scope).queryKey,
        unavailableLightningFixture,
      )
    }
  },
})

/** The only account of its wallet: no removal. */
export const OnlyAccountOfWallet = appStory({
  route: {
    pathname: '/settings/account/[accountGroupId]',
    params: { accountGroupId: importedAccountGroupFixture.id },
  },
  cache: client => {
    seedSelection(client, { accounts: severalWalletsAccountsFixture })
    for (const { chainId } of [liquidScopeFixture, bitcoinScopeFixture]) {
      client.setQueryData(
        lightningQueries.availability({ accountGroupId: importedAccountGroupFixture.id, chainId })
          .queryKey,
        unavailableLightningFixture,
      )
    }
  },
})
