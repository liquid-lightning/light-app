import type {
  AccountGroupRecord,
  AccountsState,
  ConnectedDappView,
  LightningAvailability,
  LightningScope,
  LightningStatus,
} from '@repo/wallet-core'
import type { QueryClient } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'
import {
  accountGroupFixture,
  accountsFixture,
  bitcoinScopeFixture,
  bitcoinSignetFixture,
  FIXTURE_NOW,
  liquidScopeFixture,
  liquidTestnetFixture,
  secondAccountGroupFixture,
  walletFixture,
} from '@/storybook/fixtures/wallet'

export const importedWalletFixture = {
  id: 'wallet:storybook-imported' as const,
  createdAt: walletFixture.createdAt + 7 * 24 * 3600_000,
  imported: true,
  nextAccountName: 'Account 2',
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

const DAY_MS = 24 * 3600_000

/** Five phrases with three accounts each, named as the wallet names them. */
export const manyAccountsFixture: AccountsState = {
  ...accountsFixture,
  accountGroups: [
    ...accountsFixture.accountGroups,
    { ...accountGroupFixture, groupIndex: 2, id: 'account-group:storybook-3', name: 'Account 3' },
    ...[2, 3, 4, 5].flatMap(phrase =>
      ['Imported account', 'Account 2', 'Account 3'].map((name, groupIndex) => ({
        ...accountGroupFixture,
        groupIndex,
        id: `account-group:storybook-${phrase}-${groupIndex}` as const,
        name,
        walletId: `wallet:storybook-${phrase}` as const,
      })),
    ),
  ],
  wallets: [
    ...accountsFixture.wallets,
    ...[2, 3, 4, 5].map(phrase => ({
      ...importedWalletFixture,
      id: `wallet:storybook-${phrase}` as const,
      createdAt: importedWalletFixture.createdAt + phrase * DAY_MS,
      nextAccountName: 'Account 4',
    })),
  ],
}

const unavailableLightningFixture: LightningAvailability = {
  available: false,
  reason: 'no-service-for-chain',
}

export const offStatusFixture: LightningStatus = { state: 'off' }

export const startingStatusFixture: LightningStatus = {
  state: 'starting',
  since: FIXTURE_NOW - 40_000,
}

export const nodeFailedStatusFixture: LightningStatus = { state: 'failed', code: 'node-failed' }

/** Whether `scope` offers Lightning, and its node as a passive read finds it: `null` for no service. */
export function seedNetworkLightning(
  client: QueryClient,
  scope: LightningScope,
  passive: LightningStatus | null,
) {
  client.setQueryData(
    lightningQueries.availability(scope).queryKey,
    passive === null
      ? unavailableLightningFixture
      : ({ available: true, isTestNetwork: true } satisfies LightningAvailability),
  )
  if (passive) client.setQueryData(lightningQueries.status(scope, 'passive').queryKey, passive)
}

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
  seedNetworkLightning(client, bitcoinScopeFixture, null)
  seedNetworkLightning(client, liquidScopeFixture, passive)

  if (active) {
    client.setQueryData(lightningQueries.status(liquidScopeFixture, 'active').queryKey, active)
  }
}

/** A Liquid-only dapp, verified, with its reads pre-approved. */
export const liquidDappFixture: ConnectedDappView = {
  sessionId: 'b3c1f0e2-6d1a-4c55-9a8e-2f1d7c0a9b11',
  requester: {
    metadata: {
      name: 'SideSwap',
      description: 'Liquid swaps and asset trading',
      url: 'https://sideswap.io',
      icons: [],
    },
    verified: { origin: 'https://sideswap.io', validation: 'VALID' },
  },
  accountGroupIds: [accountGroupFixture.id],
  defaultAccountGroupId: accountGroupFixture.id,
  chains: [
    {
      chainId: liquidTestnetFixture.id,
      family: 'liquid',
      name: liquidTestnetFixture.name,
      methods: [
        { id: 'getAddress', read: true },
        { id: 'getBalance', read: true },
        { id: 'signPset', read: false },
        { id: 'sendTransfer', read: false },
      ],
      preApproved: ['getAddress'],
      notifications: ['accountsChanged', 'chainChanged', 'liquid_changed'],
    },
  ],
  connectedAt: FIXTURE_NOW - 3 * 24 * 3600_000,
  expiresAt: FIXTURE_NOW + 4 * 24 * 3600_000,
}

/** A dapp on both families, its origin unverified. */
export const multichainDappFixture: ConnectedDappView = {
  sessionId: '5f8e2a74-0c3b-4e9d-8a61-d4b2e7f19c03',
  requester: {
    metadata: { name: 'Bridge Demo', url: 'https://bridge.example', icons: [] },
    verified: { origin: 'https://bridge.example', validation: 'UNKNOWN' },
  },
  accountGroupIds: [accountGroupFixture.id, secondAccountGroupFixture.id],
  defaultAccountGroupId: accountGroupFixture.id,
  chains: [
    {
      chainId: liquidTestnetFixture.id,
      family: 'liquid',
      name: liquidTestnetFixture.name,
      methods: [
        { id: 'getAddress', read: true },
        { id: 'sendTransfer', read: false },
      ],
      preApproved: [],
      notifications: ['accountsChanged', 'chainChanged', 'liquid_changed'],
    },
    {
      chainId: bitcoinSignetFixture.id,
      family: 'bitcoin',
      name: bitcoinSignetFixture.name,
      methods: [
        { id: 'getAccountAddresses', read: true },
        { id: 'signPsbt', read: false },
      ],
      preApproved: ['getAccountAddresses'],
      notifications: ['accountsChanged', 'chainChanged', 'bitcoin_changed'],
    },
  ],
  connectedAt: FIXTURE_NOW - 26 * 3600_000,
  expiresAt: FIXTURE_NOW + 6 * 24 * 3600_000,
}

/** Its site is not the one it names. */
export const mismatchedDappFixture: ConnectedDappView = {
  ...liquidDappFixture,
  sessionId: '0c9d7e51-2b84-4f36-b1aa-93e0d6c2f7a5',
  requester: {
    metadata: { name: 'Simplicity Swap', url: 'https://swap.example.com', icons: [] },
    verified: { origin: 'https://swap-example.net', validation: 'INVALID' },
  },
}

const marketDappFixture: ConnectedDappView = {
  ...liquidDappFixture,
  sessionId: 'e47a20b8-91c3-4d0f-a6b5-7f18c3d9e264',
  requester: {
    metadata: { name: 'Asset Market', url: 'https://market.example.org', icons: [] },
    verified: { origin: 'https://market.example.org', validation: 'VALID' },
  },
}

/** Four on the first account: one more than its page previews. */
export const connectedDappsFixture: ConnectedDappView[] = [
  liquidDappFixture,
  multichainDappFixture,
  mismatchedDappFixture,
  marketDappFixture,
]
