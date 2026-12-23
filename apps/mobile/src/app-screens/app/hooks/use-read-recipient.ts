import type { PaymentRequest } from '@repo/wallet-core'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { type ScopedChain, walletQueries } from '@/api/modules/wallet'
import { familyUi } from '@/common/chain-families'
import { logger } from '@/core/logging'

const log = logger.child({ module: 'recipient-address' })

/**
 * A recipient as a transfer on the network reads it, or what is wrong with it; `isUnreadable`
 * when the network's family does not know the text at all.
 */
export type RecipientReading =
  | { request: PaymentRequest }
  | { issue: string; isUnreadable: boolean }

/**
 * Reads a recipient typed for a transfer on a network (an address, or a payment
 * URI of the network's family), for a form's validation. The reading is cached
 * (`walletQueries.paymentInput`), so whatever else follows the field shares it.
 */
export function useReadRecipient() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  // Stable per language, so a form schema built on it is not rebuilt every render.
  return useCallback(
    async ({ chain, scope }: ScopedChain, text: string): Promise<RecipientReading> => {
      if (text === '') return { issue: t('Enter the recipient address.'), isUnreadable: false }

      try {
        const parsed = await queryClient.query(walletQueries.paymentInput(scope, text))

        if (parsed.status === 'invalid') {
          return {
            issue: t('Enter a valid {{family}} address.', {
              family: familyUi(chain.family).name,
            }),
            isUnreadable: true,
          }
        }
        if (parsed.status === 'wrong-network') {
          return { issue: t('This address is for a different network.'), isUnreadable: false }
        }

        return { request: parsed.request }
      } catch (error) {
        log.error('Checking the recipient address failed', error)

        return { issue: t("Couldn't check the address. Try again."), isUnreadable: false }
      }
    },
    [t, queryClient],
  )
}
