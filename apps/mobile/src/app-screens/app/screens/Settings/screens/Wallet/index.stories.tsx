import type { Meta } from '@storybook/react-native'

import { storePasscode } from '@/core/local-auth/passcode'
import { localAuthStore, PasscodeStatuses } from '@/store/modules/local-auth'
import { appStory } from '@/storybook/app-story'
import { seedSelection, walletFixture } from '@/storybook/fixtures/wallet'

import { importedWalletFixture, severalWalletsAccountsFixture } from '../fixtures'

export default {} satisfies Meta

/** The device's only wallet. */
export const Default = appStory({
  route: { pathname: '/settings/wallet/[walletId]', params: { walletId: walletFixture.id } },
  cache: seedSelection,
})

/** With the passcode 1234: Show recovery phrase asks for it in the Confirm sheet. */
export const WithPasscode = appStory({
  route: { pathname: '/settings/wallet/[walletId]', params: { walletId: walletFixture.id } },
  cache: seedSelection,
  device: () => {
    void storePasscode('1234')
    localAuthStore.useLocalAuthStore.setState({ passcodeStatus: PasscodeStatuses.Enabled })
  },
})

/** One wallet of several: titled by its number. */
export const OneOfSeveral = appStory({
  route: {
    pathname: '/settings/wallet/[walletId]',
    params: { walletId: importedWalletFixture.id },
  },
  cache: client => seedSelection(client, { accounts: severalWalletsAccountsFixture }),
})
