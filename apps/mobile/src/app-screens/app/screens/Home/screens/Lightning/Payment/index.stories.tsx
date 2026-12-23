import { LightningError, type LightningPaymentDetail, type PayInput } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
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

const paymentHash = '3f5c2a9e8b7d6c5f4e3d2c1b0a9f8e7d6c5b4a39281706f5e4d3c2b1a0f9e8d7'
const bolt11 =
  'lntb25u1pjq8xz7pp58ad3e0p7e9w0h7d4m3q6u2v5s3c9l0k2j4h6g8f0d2s4a6z8x0c2qdq2f38xy6t5wvcqzzsxqyz5vqsp5y8g4r2n6m0k3j7h5f9d1s4a8z6x2c0v5b3n7m1q9w3e5r7t9y2u4s9qyyssq'

const route: Href = {
  pathname: '/lightning/[chainId]/payment/[paymentHash]',
  params: { chainId: liquidTestnetFixture.id, paymentHash },
}

const pendingPaymentFixture: LightningPaymentDetail = {
  paymentHash,
  status: 'pending',
  assetId: lbtcAssetIdFixture,
  amount: '2500000',
  sent: '2500000',
  fee: null,
  preimage: null,
  destination: '03864ef025fde8fb587d989186ce6a4a186895ee44a926bfc370e2c366597a3f8f',
  parts: null,
  createdAt: FIXTURE_NOW - 60_000,
  completedAt: null,
  description: 'Coffee',
  bolt11,
  bolt12: null,
  routing: false,
}

const payInputFixture: PayInput = {
  request: {
    kind: 'bolt11',
    request: bolt11,
    amount: '2500000',
    description: 'Coffee',
    payee: '03864ef025fde8fb587d989186ce6a4a186895ee44a926bfc370e2c366597a3f8f',
    expiresAt: FIXTURE_NOW + 3_600_000,
    paymentHash,
  },
  fromAssetId: null,
  idempotencyKey: 'storybook-pay',
}

function seedNode(client: QueryClient) {
  seedSelection(client)
  seedLightningOn(client)
}

function paymentStory(payment: LightningPaymentDetail, device?: () => void) {
  return appStory({
    route,
    device,
    cache: client => {
      seedNode(client)
      client.setQueryData(
        lightningQueries.payment(liquidScopeFixture, paymentHash).queryKey,
        payment,
      )
    },
  })
}

/** In flight; this phone's pay call has answered. */
export const Pending = paymentStory(pendingPaymentFixture)

/** In flight while this phone's pay call still runs. */
export const Routing = paymentStory({ ...pendingPaymentFixture, routing: true })

/** Pending and the node reports no amount yet: the state is the headline. */
export const PendingWithoutAmount = paymentStory({
  ...pendingPaymentFixture,
  amount: null,
  sent: null,
})

const succeededPaymentFixture: LightningPaymentDetail = {
  ...pendingPaymentFixture,
  status: 'complete',
  fee: '2500',
  preimage: '9c1e5a7b3d2f4e6a8c0b1d3f5e7a9c2b4d6f8e0a1c3e5b7d9f2a4c6e8b0d1f3a',
  parts: 2,
  completedAt: FIXTURE_NOW - 55_000,
}

export const Succeeded = paymentStory(succeededPaymentFixture)

/** Balances hidden: what was paid is no balance, so it shows, as in the activity. */
export const SucceededBalancesHidden = paymentStory(succeededPaymentFixture, () =>
  hiddenAmountsStore.useStore.setState({ isHidden: true }),
)

export const Failed = paymentStory({
  ...pendingPaymentFixture,
  status: 'failed',
  completedAt: FIXTURE_NOW - 30_000,
})

export const Loading = appStory({ route, cache: seedNode })

export const LoadFailed = appStory({
  route,
  cache: client => {
    seedNode(client)
    seedQueryError(
      client,
      lightningQueries.payment(liquidScopeFixture, paymentHash),
      new LightningError('transport', 'The service could not be reached'),
    )
  },
})

/** A hash the node has no payment for (from a link). */
export const NotFound = appStory({
  route,
  cache: client => {
    seedNode(client)
    seedQueryError(
      client,
      lightningQueries.payment(liquidScopeFixture, paymentHash),
      new LightningError('not-found', 'No such payment'),
    )
  },
})

/** The Pay that opened the page is still running and the node has not recorded it yet. */
export const PayInFlight = appStory({
  route,
  cache: client => {
    seedNode(client)
    client.getMutationCache().build(client, lightningMutations.pay(liquidScopeFixture), {
      context: undefined,
      data: undefined,
      error: null,
      failureCount: 0,
      failureReason: null,
      isPaused: false,
      status: 'pending',
      variables: payInputFixture,
      submittedAt: FIXTURE_NOW,
    })
  },
})

/** The Pay that opened the page was rejected before the node recorded the payment. */
export const PayFailed = appStory({
  route,
  cache: client => {
    seedNode(client)
    const error = new LightningError('invalid-state', 'The node is not running')

    seedQueryError(
      client,
      lightningQueries.payment(liquidScopeFixture, paymentHash),
      new LightningError('not-found', 'No such payment'),
    )
    client.getMutationCache().build(client, lightningMutations.pay(liquidScopeFixture), {
      context: undefined,
      data: undefined,
      error,
      failureCount: 1,
      failureReason: error,
      isPaused: false,
      status: 'error',
      variables: payInputFixture,
      submittedAt: FIXTURE_NOW,
    })
  },
})
