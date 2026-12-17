import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { seedSelection } from '@/storybook/fixtures/wallet'

import { importedWalletFixture, severalWalletsAccountsFixture } from '../fixtures'

export default {} satisfies Meta

export const Create = appStory({
  route: { pathname: '/settings/add-account', params: { mode: 'create' } },
  cache: seedSelection,
})

export const Import = appStory({
  route: { pathname: '/settings/add-account', params: { mode: 'import' } },
  cache: seedSelection,
})

/** Several wallets: creating names the wallet the account derives from. */
export const CreateInWallet = appStory({
  route: {
    pathname: '/settings/add-account',
    params: { mode: 'create', walletId: importedWalletFixture.id },
  },
  cache: client => seedSelection(client, { accounts: severalWalletsAccountsFixture }),
})
