import {
  isLightningError,
  isLightningOutcomeUnknown,
  LIQUID_DEFAULT_TARGET_BLOCKS,
} from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations } from '@/api/modules/lightning'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { ReviewPage } from '@/app-screens/app/screens/Home/components/ReviewPage'
import { useSendErrorMessage } from '@/app-screens/app/screens/Home/hooks/use-send-error-message'
import { useMsatFormat } from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import { baseUnitsToMsat } from '@/app-screens/app/screens/Home/lightning/msat-units'
import { FeeSpeedPicker } from '@/common/FeeSpeedPicker'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'

import type { InspectedTopUp } from './TopUpForm'

/** A top-up the wallet quoted, ready to send once at the chosen speed. */
export type ReviewedTopUp = Omit<InspectedTopUp, 'draft'>

type Props = {
  reviewed: ReviewedTopUp
  onBack: () => void
  onSent: (txid: string) => void
}

/** The top-up as the wallet would send it, its fee speed, and the send itself. */
export function TopUpReview({ reviewed, onBack, onSent }: Props) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const { format } = useMsatFormat()
  const lightningErrorMessage = useLightningErrorMessage()
  const sendErrorMessage = useSendErrorMessage()
  const topUp = useMutation(lightningMutations.topUp(scope))
  const [targetBlocks, setTargetBlocks] = useState<number>(LIQUID_DEFAULT_TARGET_BLOCKS)

  const { asset, input, review } = reviewed
  const quote =
    review.quotes.find(candidate => candidate.targetBlocks === targetBlocks) ??
    review.quotes[review.quotes.length - 1]
  const { feeRateSatsPerKvb, feeSats } = quote
  const sent = { ...input, fee: { feeRateSatsPerKvb, feeSats } }
  const idempotencyKey = useIdempotencyKey(sent)
  const outcomeUnknown = isLightningOutcomeUnknown(topUp.error)

  const failure = (() => {
    if (!topUp.error) return null
    if (isLightningError(topUp.error)) {
      return lightningErrorMessage.ofError(topUp.error, t("Couldn't top up. Try again."))
    }

    return sendErrorMessage('send', topUp.error)
  })()

  return (
    <ReviewPage
      // The quote's amount: what a typed amount or the wallet's send-all moves at this speed.
      title={t('Top up {{amount}}', { amount: format(baseUnitsToMsat(quote.amount), asset) })}
      description={t('From your wallet to your Lightning node.')}
      confirmLabel={t('Top up')}
      pendingLabel={t('Sending…')}
      onConfirm={() =>
        topUp.mutate(
          { input: { ...sent, idempotencyKey }, quote },
          { onSuccess: ({ txid }) => onSent(txid) },
        )
      }
      isPending={topUp.isPending}
      outcomeUnknown={outcomeUnknown}
      failure={failure}
      onBack={onBack}
    >
      <FeeSpeedPicker
        value={quote.targetBlocks}
        quotes={review.quotes}
        isDisabled={topUp.isPending || outcomeUnknown}
        onChange={setTargetBlocks}
      />
    </ReviewPage>
  )
}
