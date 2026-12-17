import { LightningError, type LightningInvoice } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  FIXTURE_NOW,
  lbtcAssetIdFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  seedSelection,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

export default {} satisfies Meta

const paymentHash = '7d6c5b4a39281706f5e4d3c2b1a0f9e8d73f5c2a9e8b7d6c5f4e3d2c1b0a9f8e'
const bolt11 =
  'lntb10u1pjq8xz7pp50mvh5f3n9q2rgp0w47nj6d9lq5hdx4vh8c6z2ff8kq0r3yv7kuxsdq2vdhkven9v5cqzzsxqyz5vqsp5k3m6n9q2r5t8v1w4y7z0b3c6d9f2g5h8j1k4m7n0p3q6r9s2t5v8w9qyyssq'

const route: Href = {
  pathname: '/lightning/[chainId]/invoice/[paymentHash]',
  params: { chainId: liquidTestnetFixture.id, paymentHash },
}

const unpaidInvoiceFixture: LightningInvoice = {
  paymentHash,
  assetId: lbtcAssetIdFixture,
  amount: '1000000',
  description: 'Lunch split',
  label: 'lightspear-1734436800000',
  shareText: bolt11,
  qrText: bolt11.toUpperCase(),
  status: 'unpaid',
  createdAt: FIXTURE_NOW - 120_000,
  paidAt: null,
  received: null,
  expiresAt: FIXTURE_NOW + 3_480_000,
  preimage: null,
}

function seedNode(client: QueryClient) {
  seedSelection(client)
  seedLightningOn(client)
}

function invoiceStory(invoice: LightningInvoice) {
  return appStory({
    route,
    cache: client => {
      seedNode(client)
      client.setQueryData(
        lightningQueries.invoice(liquidScopeFixture, paymentHash).queryKey,
        invoice,
      )
    },
  })
}

export const Unpaid = invoiceStory(unpaidInvoiceFixture)

export const UnpaidAnyAmount = invoiceStory({ ...unpaidInvoiceFixture, amount: null })

export const Paid = invoiceStory({
  ...unpaidInvoiceFixture,
  status: 'paid',
  paidAt: FIXTURE_NOW - 60_000,
  received: '1000000',
  preimage: '2b4d6f8e0a1c3e5b7d9f2a4c6e8b0d1f3a9c1e5a7b3d2f4e6a8c0b1d3f5e7a9c',
})

export const Expired = invoiceStory({
  ...unpaidInvoiceFixture,
  status: 'expired',
  createdAt: FIXTURE_NOW - 7_200_000,
  expiresAt: FIXTURE_NOW - 3_600_000,
})

export const Loading = appStory({ route, cache: seedNode })

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedNode(client)
    seedQueryError(
      client,
      lightningQueries.invoice(liquidScopeFixture, paymentHash),
      new LightningError('transport', 'The service could not be reached'),
    )
  },
})

/** A hash the node has no invoice for (from a link). */
export const NotFound = appStory({
  route,
  cache: client => {
    seedNode(client)
    seedQueryError(
      client,
      lightningQueries.invoice(liquidScopeFixture, paymentHash),
      new LightningError('not-found', 'No such invoice'),
    )
  },
})
