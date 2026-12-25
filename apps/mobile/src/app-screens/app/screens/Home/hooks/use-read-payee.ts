import type { PayableRequest, PaymentInput } from '@repo/wallet-core'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { lightningQueries } from '@/api/modules/lightning'
import { type ScopedChain, useWalletSelection } from '@/api/modules/wallet'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useReadRecipient } from '@/app-screens/app/hooks/use-read-recipient'

/** Whom a text names on one network, or what is wrong with it there. */
type PayeeReading =
  /** `assetId`, `amount`: what a payment link asks for. */
  | { kind: 'address'; address: string; amount: string | undefined; assetId: string | undefined }
  | { kind: 'request'; request: PayableRequest }
  /** A Lightning request of the network, where Lightning is not turned on. */
  | { kind: 'lightning-off' }
  /** `isUnreadable`: the network does not know the text for anything of its own. */
  | { kind: 'issue'; issue: string; isUnreadable: boolean }

const isPayable = (input: PaymentInput): input is PayableRequest =>
  input.kind === 'bolt11' || input.kind === 'bolt12' || input.kind === 'asset-invoice'

/**
 * Reads a pasted, scanned or typed recipient on the one network it is meant for. With Lightning
 * on there its node first decodes a Lightning request; what the node says of anything else counts
 * only when the network's family cannot read it either.
 */
export function useReadPayee() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { selected } = useWalletSelection()
  const lightningErrors = useLightningErrorMessage()
  const readRecipient = useReadRecipient()

  // Why a Lightning read of the text is neither an address nor something to pay; null when the
  // node does not know it at all.
  const unpayableIssueOf = (input: Exclude<PaymentInput, PayableRequest | { kind: 'address' }>) => {
    switch (input.kind) {
      case 'wrong-network':
        return t('This is for a different network.')
      case 'unsupported':
        return input.what === 'lnurl'
          ? t("LNURL and Lightning addresses aren't supported.")
          : t('This is an invoice request. Ask for an invoice or an offer to pay.')
      case 'invalid':
        if (input.reason === 'unrecognized') return null

        return input.reason === 'bad-invoice'
          ? t("Can't decode this invoice.")
          : t("This asset invoice isn't valid.")
    }
  }

  // The account's Lightning on the network, as `useLightning` reads it.
  const lightningOn = async ({ scope }: ScopedChain): Promise<'on' | 'off' | 'none'> => {
    const availability = await queryClient.query(lightningQueries.availability(scope))

    if (!availability.available) return 'none'

    const status = await queryClient.query(lightningQueries.status(scope, 'passive'))

    return status.state === 'off' ? 'off' : 'on'
  }

  const readOn = async (scopedChain: ScopedChain, text: string): Promise<PayeeReading> => {
    const { scope } = scopedChain
    let lightningIssue: string | null = null

    if (text !== '') {
      const lightning = await lightningOn(scopedChain)

      if (
        lightning === 'off' &&
        (await queryClient.query(lightningQueries.looksLikeRequest(scope, text)))
      ) {
        return { kind: 'lightning-off' }
      }
      if (lightning === 'on') {
        try {
          const input = await queryClient.query(lightningQueries.paymentInput(scope, text))

          if (isPayable(input)) return { kind: 'request', request: input }
          if (input.kind !== 'address') lightningIssue = unpayableIssueOf(input)
        } catch (error) {
          lightningIssue = lightningErrors.ofError(
            error,
            t("Couldn't read the invoice. Try again."),
          )
        }
      }
    }

    const reading = await readRecipient(scopedChain, text)

    if ('issue' in reading) {
      return {
        kind: 'issue',
        issue: lightningIssue ?? reading.issue,
        isUnreadable: lightningIssue === null && reading.isUnreadable,
      }
    }

    const { address, amount, assetId } = reading.request

    return { kind: 'address', address, amount, assetId }
  }

  /** Whether a network shown other than `scopedChain` knows the text for one of its own. */
  const isForAnother = async ({ chain }: ScopedChain, text: string) => {
    for (const other of selected) {
      if (other.chain.id === chain.id) continue

      const reading = await readOn(other, text)

      if (reading.kind !== 'issue' || !reading.isUnreadable) return true
    }

    return false
  }

  return { readOn, isForAnother }
}
