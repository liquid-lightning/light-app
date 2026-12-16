import type { ConfirmationRequest } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { shortId } from '@/helpers/formatters'

// The fields the copy uses from the core's read confirmations; the core has
// no page-specific types or guards for them.
const readRequestDataSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('liquid.getAddress'), confidential: z.boolean(), index: z.number() }),
  z.object({ kind: z.literal('liquid.getBalance') }),
  z.object({ kind: z.literal('liquid.getUTXOs') }),
  z.object({ kind: z.literal('liquid.getWalletDescriptor') }),
  z.object({ kind: z.literal('lightning.getInfo') }),
  z.object({ kind: z.literal('lightning.getBalance') }),
  z.object({ kind: z.literal('lightning.lookupInvoice'), paymentHash: z.string() }),
  z.object({ kind: z.literal('lightning.verifyMessage') }),
])

// A payment hash shown in a sentence keeps its ends, as Lightning screens shorten ids.
const PAYMENT_HASH_KEEP = 10

type ReadRequestCopy = { title: string; message: string }

/**
 * The app's own copy for the read requests that have no page of their own, so
 * they read in the active language. Any other request keeps the core's
 * English copy.
 */
export function useReadRequestCopy() {
  const { t } = useTranslation()

  return (request: ConfirmationRequest): ReadRequestCopy | undefined => {
    const parsed = readRequestDataSchema.safeParse(request.data)

    if (!parsed.success) return undefined

    const data = parsed.data

    switch (data.kind) {
      case 'liquid.getAddress':
        return {
          title: t('Share Liquid address?'),
          message: data.confidential
            ? t(
                'A dapp wants to read the confidential Liquid address #{{index}} of this account.',
                {
                  index: data.index,
                },
              )
            : t('A dapp wants to read the explicit Liquid address #{{index}} of this account.', {
                index: data.index,
              }),
        }
      case 'liquid.getBalance':
        return {
          title: t('Share Liquid balance?'),
          message: t('A dapp wants to read the Liquid balance for this account.'),
        }
      case 'liquid.getUTXOs':
        return {
          title: t('Share coins?'),
          message: t("A dapp wants to read this account's coins (unspent outputs)."),
        }
      case 'liquid.getWalletDescriptor':
        return {
          title: t('Share Liquid descriptor?'),
          message: t('A dapp wants to read the public Liquid wallet descriptor for this account.'),
        }
      case 'lightning.getInfo':
        return {
          title: t('Share Lightning node info?'),
          message: t(
            "A dapp wants to read the public key, alias and network of this account's Lightning node.",
          ),
        }
      case 'lightning.getBalance':
        return {
          title: t('Share Lightning balance?'),
          message: t(
            'A dapp wants to read how much this account can send and receive over Lightning.',
          ),
        }
      case 'lightning.lookupInvoice':
        return {
          title: t('Share payment status?'),
          message: t(
            'A dapp wants to read the status of the Lightning invoice or payment {{paymentHash}}.',
            { paymentHash: shortId(data.paymentHash, PAYMENT_HASH_KEEP) },
          ),
        }
      case 'lightning.verifyMessage':
        return {
          title: t('Verify a message?'),
          message: t(
            "A dapp wants this account's Lightning node to check a message signature. Nothing is signed.",
          ),
        }
    }
  }
}
