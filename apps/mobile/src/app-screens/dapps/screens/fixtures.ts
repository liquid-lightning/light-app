import type { ConnectedDappView, DappRequester } from '@repo/wallet-core'
import type { QueryClient } from '@tanstack/react-query'

import { walletQueries } from '@/api/modules/wallet'
import {
  accountGroupFixture,
  bitcoinSignetFixture,
  FIXTURE_NOW,
  liquidTestnetFixture,
  secondAccountGroupFixture,
} from '@/storybook/fixtures/wallet'

const DAY_MS = 24 * 3600_000

export const verifiedRequesterFixture: DappRequester = {
  metadata: {
    name: 'Simplicity Swap',
    description: 'Swap Liquid assets with Simplicity contracts.',
    url: 'https://swap.example.com',
    icons: [],
  },
  verified: { origin: 'https://swap.example.com', validation: 'VALID' },
}

/** A dapp on Liquid and Bitcoin, with some reads allowed without approval. */
export const multichainDappFixture: ConnectedDappView = {
  sessionId: 'session:storybook-swap',
  requester: verifiedRequesterFixture,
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
      notifications: [],
    },
    {
      chainId: bitcoinSignetFixture.id,
      family: 'bitcoin',
      name: bitcoinSignetFixture.name,
      methods: [
        { id: 'getAccountAddresses', read: true },
        { id: 'signPsbt', read: false },
      ],
      preApproved: [],
      notifications: [],
    },
  ],
  connectedAt: FIXTURE_NOW - 3 * DAY_MS,
  expiresAt: FIXTURE_NOW + 4 * DAY_MS,
}

/** A Liquid-only dapp the transport could not verify. */
export const unverifiedDappFixture: ConnectedDappView = {
  sessionId: 'session:storybook-market',
  requester: {
    metadata: { name: 'Asset Market', url: 'https://market.example.org', icons: [] },
    verified: { origin: 'https://market.example.org', validation: 'UNKNOWN' },
  },
  accountGroupIds: [accountGroupFixture.id, secondAccountGroupFixture.id],
  defaultAccountGroupId: accountGroupFixture.id,
  chains: [
    {
      chainId: liquidTestnetFixture.id,
      family: 'liquid',
      name: liquidTestnetFixture.name,
      methods: [
        { id: 'getBalance', read: true },
        { id: 'signMessage', read: false },
      ],
      preApproved: ['getBalance'],
      notifications: [],
    },
  ],
  connectedAt: FIXTURE_NOW - DAY_MS,
  expiresAt: FIXTURE_NOW + 6 * DAY_MS,
}

/** A dapp whose claimed site does not match the one it was opened from. */
export const mismatchedDappFixture: ConnectedDappView = {
  ...unverifiedDappFixture,
  sessionId: 'session:storybook-mismatch',
  requester: {
    metadata: { name: 'Simplicity Swap', url: 'https://swap.example.com', icons: [] },
    verified: { origin: 'https://swap-example.net', validation: 'INVALID' },
  },
}

/** A dapp connected to the other account only: the selected account's lists leave it out. */
export const otherAccountDappFixture: ConnectedDappView = {
  ...multichainDappFixture,
  sessionId: 'session:storybook-other',
  accountGroupIds: [secondAccountGroupFixture.id],
  defaultAccountGroupId: secondAccountGroupFixture.id,
}

export const dappSessionsFixture: ConnectedDappView[] = [
  multichainDappFixture,
  unverifiedDappFixture,
  mismatchedDappFixture,
  otherAccountDappFixture,
]

export function seedDappSessions(
  client: QueryClient,
  sessions: ConnectedDappView[] = dappSessionsFixture,
) {
  client.setQueryData(walletQueries.dappSessions().queryKey, sessions)
}
