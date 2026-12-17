import type {
  AccountGroupRecord,
  AccountsState,
  LightningAvailability,
  LightningStatus,
} from '@repo/wallet-core'
import type { QueryClient } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import {
  accountsFixture,
  bitcoinScopeFixture,
  FIXTURE_NOW,
  liquidScopeFixture,
  walletFixture,
} from '@/storybook/fixtures/wallet'

export const importedWalletFixture = {
  id: 'wallet:storybook-imported' as const,
  createdAt: walletFixture.createdAt + 7 * 24 * 3600_000,
  imported: true,
}

export const importedAccountGroupFixture: AccountGroupRecord = {
  chainAccountIds: [],
  createdAt: importedWalletFixture.createdAt,
  groupIndex: 0,
  id: 'account-group:storybook-imported',
  kind: 'multichain',
  name: 'Imported',
  updatedAt: importedWalletFixture.createdAt,
  walletId: importedWalletFixture.id,
}

/** Two recovery phrases on the device: the created one and an imported one. */
export const severalWalletsAccountsFixture: AccountsState = {
  accountGroups: [...accountsFixture.accountGroups, importedAccountGroupFixture],
  selectedAccountGroupId: accountsFixture.selectedAccountGroupId,
  wallets: [...accountsFixture.wallets, importedWalletFixture],
}

export const unavailableLightningFixture: LightningAvailability = {
  available: false,
  reason: 'no-service-for-chain',
}

export const offStatusFixture: LightningStatus = { state: 'off' }

export const startingStatusFixture: LightningStatus = {
  state: 'starting',
  since: FIXTURE_NOW - 40_000,
}

export const nodeFailedStatusFixture: LightningStatus = { state: 'failed', code: 'node-failed' }

/** Lightning offered on Liquid only (no service on Bitcoin), its node in `status`. */
export function seedLiquidLightning(
  client: QueryClient,
  {
    passive,
    active,
  }: {
    passive: LightningStatus
    active?: LightningStatus
  },
) {
  client.setQueryData(
    lightningQueries.availability(bitcoinScopeFixture).queryKey,
    unavailableLightningFixture,
  )
  client.setQueryData(lightningQueries.availability(liquidScopeFixture).queryKey, {
    available: true,
    isTestNetwork: true,
  } satisfies LightningAvailability)
  client.setQueryData(lightningQueries.status(liquidScopeFixture, 'passive').queryKey, passive)

  if (active) {
    client.setQueryData(lightningQueries.status(liquidScopeFixture, 'active').queryKey, active)
  }
}
