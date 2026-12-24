import type { Msat, PaymentInput } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import { seedNodeRunning } from '@/storybook/fixtures/lightning'
import {
  accountGroupFixture,
  FIXTURE_NOW,
  liquidScopeFixture,
  liquidTestnetFixture,
} from '@/storybook/fixtures/wallet'

export default {} satisfies Meta

const HOUR_MS = 3_600_000
const invoice = 'lntb400u1pjq8xz7pp58ad3e0p7e9w0h7d4m3q6u2v5s3c9l0k2j4h6g8f0d2s4a6z8x0c2q'

/** A pasted invoice the node reads: Continue opens the payment and its parameters. */
const withInvoice = (amount: Msat | null) =>
  appStory({
    route: {
      pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/custom-payment',
      params: {
        accountGroupId: accountGroupFixture.id,
        chainId: liquidTestnetFixture.id,
        request: invoice,
      },
    },
    cache: client => {
      seedNodeRunning(client)
      client.setQueryData(lightningQueries.paymentInput(liquidScopeFixture, invoice).queryKey, {
        kind: 'bolt11',
        request: invoice,
        amount,
        description: 'Coffee',
        expiresAt: FIXTURE_NOW + HOUR_MS,
        payee: '02f1a8c87607f415c8f22c00593002775941dea48869ce23096af27b0cfdcc0b69',
        paymentHash: 'a1f3c6e2b7d84f0e9c5a2b1d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f',
      } satisfies PaymentInput)
    },
  })

export const Invoice = withInvoice('40000000')

/** The invoice names no amount: the payer types it. */
export const AnyAmountInvoice = withInvoice(null)

/** The first step: the invoice or offer to pay. */
export const Default = appStory({
  route: {
    pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/custom-payment',
    params: { accountGroupId: accountGroupFixture.id, chainId: liquidTestnetFixture.id },
  },
  cache: client => seedNodeRunning(client),
})
