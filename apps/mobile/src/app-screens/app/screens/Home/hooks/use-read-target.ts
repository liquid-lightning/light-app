import type { Holding, PayableRequest, PaymentInput } from '@repo/wallet-core'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { lightningQueries } from '@/api/modules/lightning'
import { type ScopedChain, useWalletSelection } from '@/api/modules/wallet'
import { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useReadRecipient } from '@/app-screens/app/hooks/use-read-recipient'
import { isEmptied, isOnlyOnLightning, positionOf } from '@/app-screens/app/screens/Home/holdings'

/** Where a send goes, as the recipient's text names it, or what is wrong with it. */
export type TargetReading =
  /** `holding`: the one a payment link asks for, else the one picked, or the address's network's coin. */
  | { rail: 'chain'; holding: Holding; address: string; amount: string | undefined }
  | { rail: 'lightning'; request: PayableRequest; lightningChain: ScopedChain }
  /** `isUnreadable`: no selected network knows the text for anything of its own. */
  | { rail: null; issue: string; isUnreadable: boolean }

const isPayable = (input: PaymentInput): input is PayableRequest =>
  input.kind === 'bolt11' || input.kind === 'bolt12' || input.kind === 'asset-invoice'

/**
 * Reads a pasted, scanned or typed recipient on every selected network, the picked holding's
 * first: a Bitcoin address with L-BTC picked sends BTC. With Lightning on a network, its node
 * first decodes a Lightning request; what the node says of anything else counts only when the
 * network's family cannot read it either.
 */
export function useReadTarget(assets: readonly Holding[]) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { selected } = useWalletSelection()
  const isLightningOn = useLightningChains().some(({ isEnabled }) => isEnabled)
  const lightningErrors = useLightningErrorMessage()
  const readRecipient = useReadRecipient()

  const failed = (issue: string, isUnreadable = false): TargetReading => ({
    rail: null,
    issue,
    isUnreadable,
  })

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

  // Whether the account enabled Lightning on the network, as `useLightning` reads it.
  const isLightningOnFor = async ({ scope }: ScopedChain) => {
    const availability = await queryClient.query(lightningQueries.availability(scope))

    if (!availability.available) return false

    return (await queryClient.query(lightningQueries.status(scope, 'passive'))).state !== 'off'
  }

  const readOn = async (
    scopedChain: ScopedChain,
    picked: Holding | undefined,
    text: string,
  ): Promise<TargetReading> => {
    let lightningIssue: string | null = null

    if (text !== '' && (await isLightningOnFor(scopedChain))) {
      try {
        const input = await queryClient.query(
          lightningQueries.paymentInput(scopedChain.scope, text),
        )

        if (isPayable(input)) {
          return { rail: 'lightning', request: input, lightningChain: scopedChain }
        }
        if (input.kind !== 'address') lightningIssue = unpayableIssueOf(input)
      } catch (error) {
        lightningIssue = lightningErrors.ofError(error, t("Couldn't read the invoice. Try again."))
      }
    }

    const reading = await readRecipient(scopedChain, text)

    if ('issue' in reading) {
      if (lightningIssue !== null) return failed(lightningIssue)

      return failed(reading.issue, reading.isUnreadable)
    }

    const { address, amount, assetId } = reading.request
    const { chain } = scopedChain
    const asked =
      assetId === undefined
        ? (picked ?? assets.find(({ chainId, isNative }) => isNative && chainId === chain.id))
        : assets.find(candidate => candidate.assetId === assetId && !isEmptied(candidate))

    if (!asked) {
      return failed(
        assetId === undefined
          ? t("{{network}} hasn't synced yet. Try again in a moment.", { network: chain.name })
          : t("This payment link asks for an asset you don't have."),
      )
    }
    // An address takes what the wallet itself holds.
    if (!positionOf(asked, 'onchain') || isOnlyOnLightning(asked)) {
      return failed(
        t('{{symbol}} is only on Lightning. Enter a Lightning invoice.', { symbol: asked.symbol }),
      )
    }

    return { rail: 'chain', holding: asked, address, amount }
  }

  /** `picked`: the holding to send unless the text names another; none when nothing is picked. */
  return async (picked: Holding | undefined, text: string): Promise<TargetReading> => {
    if (text === '') return failed(t('Enter the recipient address.'))

    const inOrder = [
      ...selected.filter(({ chain }) => chain.id === picked?.chainId),
      ...selected.filter(({ chain }) => chain.id !== picked?.chainId),
    ]
    let issue: TargetReading | undefined

    for (const scopedChain of inOrder) {
      const reading = await readOn(
        scopedChain,
        picked?.chainId === scopedChain.chain.id ? picked : undefined,
        text,
      )

      if (reading.rail !== null) return reading
      // A network that knows the text for one of its own says best what is wrong with it.
      if (!reading.isUnreadable) issue ??= reading
    }

    return (
      issue ??
      failed(
        isLightningOn
          ? t('Enter a valid address or Lightning invoice.')
          : t('Enter a valid address.'),
        true,
      )
    )
  }
}
