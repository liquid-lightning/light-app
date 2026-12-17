import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { seedSelection, walletFixture } from '@/storybook/fixtures/wallet'

import { importedWalletFixture, severalWalletsAccountsFixture } from '../fixtures'

export default {} satisfies Meta

/** The device's only wallet. */
export const Default = appStory({
  route: { pathname: '/settings/wallet/[walletId]', params: { walletId: walletFixture.id } },
  cache: seedSelection,
})

/** One wallet of several: titled by its number. */
export const OneOfSeveral = appStory({
  route: {
    pathname: '/settings/wallet/[walletId]',
    params: { walletId: importedWalletFixture.id },
  },
  cache: client => seedSelection(client, { accounts: severalWalletsAccountsFixture }),
})
