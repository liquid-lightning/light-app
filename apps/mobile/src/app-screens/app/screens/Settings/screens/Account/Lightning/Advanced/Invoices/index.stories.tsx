import type { LightningInvoice } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import {
  accountGroupFixture,
  FIXTURE_NOW,
  lbtcAssetIdFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

import { seedNodeRunning } from '../fixtures'

export default {} satisfies Meta

const route: Href = {
  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/invoices',
  params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
}

const HOUR_MS = 3_600_000
const bolt11 =
  'lntb250u1pn9x7kpp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdq5xysxxatsyp3k7enxv4jsxqzpusp5zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zygs9qrsgq'

/** Newest first: one unpaid, one paid in the issued asset, one expired without an amount. */
const invoicesFixture: LightningInvoice[] = [
  {
    paymentHash: '0001020304050607080900010203040506070809000102030405060708090102',
    assetId: lbtcAssetIdFixture,
    amount: '25000000',
    description: 'Coffee',
    label: 'invoice-3',
    shareText: bolt11,
    qrText: bolt11.toUpperCase(),
    status: 'unpaid',
    createdAt: FIXTURE_NOW - 10 * 60_000,
    paidAt: null,
    received: null,
    expiresAt: FIXTURE_NOW + 50 * 60_000,
    preimage: null,
  },
  {
    paymentHash: '1112131415161718191a1112131415161718191a1112131415161718191a1b1c',
    assetId: usdtAssetIdFixture,
    amount: '2000000000000',
    description: 'Invoice #42',
    label: 'invoice-2',
    shareText: `${bolt11}?asset=usdt`,
    qrText: `${bolt11}?asset=usdt`,
    status: 'paid',
    createdAt: FIXTURE_NOW - 26 * HOUR_MS,
    paidAt: FIXTURE_NOW - 25 * HOUR_MS,
    received: '2000000000000',
    expiresAt: FIXTURE_NOW - 25 * HOUR_MS,
    preimage: '2122232425262728292a2122232425262728292a2122232425262728292a2b2c',
  },
  {
    paymentHash: '3132333435363738393a3132333435363738393a3132333435363738393a3b3c',
    assetId: lbtcAssetIdFixture,
    amount: null,
    description: null,
    label: 'invoice-1',
    shareText: bolt11,
    qrText: bolt11.toUpperCase(),
    status: 'expired',
    createdAt: FIXTURE_NOW - 72 * HOUR_MS,
    paidAt: null,
    received: null,
    expiresAt: FIXTURE_NOW - 71 * HOUR_MS,
    preimage: null,
  },
]

function seedInvoices(client: QueryClient, invoices: LightningInvoice[]) {
  seedNodeRunning(client)
  client.setQueryData(lightningQueries.invoices(liquidScopeFixture).queryKey, invoices)
}

export const Default = appStory({ route, cache: client => seedInvoices(client, invoicesFixture) })

export const Empty = appStory({ route, cache: client => seedInvoices(client, []) })

export const Loading = appStory({ route, cache: client => seedNodeRunning(client) })

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedNodeRunning(client)
    seedQueryError(
      client,
      lightningQueries.invoices(liquidScopeFixture),
      new Error('The node is unreachable'),
    )
  },
})
