import {
  type AccountGroupId,
  type ConnectedDappView,
  LightningError,
  type LightningStatus,
} from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { walletQueries } from '@/api/modules/wallet'
import { storePasscode } from '@/core/local-auth/passcode'
import { localAuthStore, PasscodeStatuses } from '@/store/modules/local-auth'
import { appStory } from '@/storybook/app-story'
import { activeOnStatusFixture, passiveOnStatusFixture } from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  bitcoinScopeFixture,
  liquidScopeFixture,
  secondAccountGroupFixture,
  seedSelection,
  importedAccountGroupFixture,
  severalWalletsAccountsFixture,
} from '@/storybook/fixtures/wallet'
import { seedMutation, seedQueryError } from '@/storybook/query-cache'

import {
  connectedDappsFixture,
  offStatusFixture,
  seedLiquidLightning,
  seedNetworkLightning,
} from '../../fixtures'
import {
  allLiquidChainsFixture,
  liquidMainnetScopeFixture,
  liquidRegtestScopeFixture,
} from '../fixtures'

export default {} satisfies Meta

const routeOf = (accountGroupId: AccountGroupId): Href => ({
  pathname: '/settings/account/[accountGroupId]',
  params: { accountGroupId },
})

const seedDapps = (client: QueryClient, dapps: ConnectedDappView[] = connectedDappsFixture) =>
  client.setQueryData(walletQueries.dappSessions().queryKey, dapps)

/** Lightning on Liquid and its testnet, each off or on. */
function seedTwoNetworks(client: QueryClient, main: LightningStatus, test: LightningStatus) {
  seedSelection(client, { chains: allLiquidChainsFixture })
  seedNetworkLightning(client, bitcoinScopeFixture, null)
  seedNetworkLightning(client, liquidRegtestScopeFixture, null)
  seedNetworkLightning(client, liquidMainnetScopeFixture, main)
  seedNetworkLightning(client, liquidScopeFixture, test)
}

/** Lightning offered and off; three dapps fit the page. */
export const Default = appStory({
  route: routeOf(accountGroupFixture.id),
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: offStatusFixture })
    seedDapps(client, connectedDappsFixture.slice(0, 3))
  },
})

/** Four dapps: the last one is behind "All dapps". */
export const LightningOn = appStory({
  route: routeOf(accountGroupFixture.id),
  cache: client => {
    seedSelection(client)
    seedLiquidLightning(client, { passive: passiveOnStatusFixture })
    seedDapps(client)
  },
})

export const LightningOnSeveral = appStory({
  route: routeOf(accountGroupFixture.id),
  cache: client => {
    seedTwoNetworks(client, passiveOnStatusFixture, passiveOnStatusFixture)
    seedDapps(client)
  },
})

/** Offered on two networks and off: turning it on asks on which. The first works, the second fails. */
export const LightningOffSeveral = appStory({
  route: routeOf(accountGroupFixture.id),
  cache: client => {
    seedTwoNetworks(client, offStatusFixture, offStatusFixture)
    seedDapps(client, [])

    let isFirst = true
    seedMutation(client, lightningMutations.enable(), async () => {
      if (!isFirst) throw new LightningError('transport', 'The service did not answer')
      isFirst = false

      return { restored: false, status: activeOnStatusFixture }
    })
  },
  // Turning it on asks for the passcode, 1234.
  device: () => {
    void storePasscode('1234')
    localAuthStore.useLocalAuthStore.setState({ passcodeStatus: PasscodeStatuses.Enabled })
  },
})

/** No network offers Lightning: nothing says so. */
export const LightningUnavailable = appStory({
  route: routeOf(accountGroupFixture.id),
  cache: client => {
    seedSelection(client)
    seedNetworkLightning(client, liquidScopeFixture, null)
    seedNetworkLightning(client, bitcoinScopeFixture, null)
    seedDapps(client)
  },
})

/** Neither Lightning nor the dapps read yet. */
export const Loading = appStory({
  route: routeOf(accountGroupFixture.id),
  cache: seedSelection,
})

export const LoadFailed = appStory({
  route: routeOf(accountGroupFixture.id),
  cache: client => {
    seedSelection(client)
    seedNetworkLightning(client, bitcoinScopeFixture, null)
    seedQueryError(
      client,
      lightningQueries.availability(liquidScopeFixture),
      new Error('Network request failed'),
    )
    seedQueryError(client, walletQueries.dappSessions(), new Error('The wallet is locked'))
  },
})

/** The only account of its phrase, without dapps: no removal. */
export const OnlyAccountOfPhrase = appStory({
  route: routeOf(importedAccountGroupFixture.id),
  cache: client => {
    seedSelection(client, { accounts: severalWalletsAccountsFixture })
    for (const { chainId } of [liquidScopeFixture, bitcoinScopeFixture]) {
      seedNetworkLightning(
        client,
        { accountGroupId: importedAccountGroupFixture.id, chainId },
        chainId === liquidScopeFixture.chainId ? offStatusFixture : null,
      )
    }
    seedDapps(client, [])
  },
})

/** Another account than the one Home shows. */
export const OtherAccount = appStory({
  route: routeOf(secondAccountGroupFixture.id),
  cache: client => {
    seedSelection(client)
    for (const { chainId } of [liquidScopeFixture, bitcoinScopeFixture]) {
      seedNetworkLightning(
        client,
        { accountGroupId: secondAccountGroupFixture.id, chainId },
        chainId === liquidScopeFixture.chainId ? offStatusFixture : null,
      )
    }
    seedDapps(client)
  },
})
