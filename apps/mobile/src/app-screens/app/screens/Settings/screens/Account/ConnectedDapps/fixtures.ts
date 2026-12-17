import type { ConnectedDappView } from '@repo/wallet-core'

import {
  accountGroupFixture,
  bitcoinSignetFixture,
  FIXTURE_NOW,
  liquidTestnetFixture,
  secondAccountGroupFixture,
} from '@/storybook/fixtures/wallet'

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

export const connectedDappsFixture: ConnectedDappView[] = [liquidDappFixture, multichainDappFixture]
