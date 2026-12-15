import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { parseRecipientAddress } from '@/api/modules/wallet'
import { logger } from '@/core/logging'

const log = logger.child({ module: 'recipient-address' })

/**
 * What is wrong with a Liquid address typed as a recipient, for a form's
 * validation; null when it is an address of the selected network.
 */
export function useRecipientAddressIssue() {
  const { t } = useTranslation()

  // Stable per language, so a form schema built on it is not rebuilt every render.
  return useCallback(
    async (address: string): Promise<string | null> => {
      if (address === '') return t('Enter the recipient address.')

      try {
        const parsed = await parseRecipientAddress(address)

        if (parsed.status === 'invalid') return t('Enter a valid Liquid address.')
        if (parsed.status === 'wrong-network') return t('This address is for a different network.')

        return null
      } catch (error) {
        log.error('Checking the recipient address failed', error)

        return t("Couldn't check the address. Try again.")
      }
    },
    [t],
  )
}
