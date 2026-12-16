import {
  DEFAULT_FEE_SPEED,
  type FeeSpeed,
  isLightningError,
  isLightningOutcomeUnknown,
} from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations } from '@/api/modules/lightning'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { ReviewPage } from '@/app-screens/app/screens/Home/components/ReviewPage'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { useSendErrorMessage } from '@/app-screens/app/screens/Home/hooks/use-send-error-message'
import { baseUnitsToMsat } from '@/app-screens/app/screens/Home/msat-units'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import { FeeSpeedPicker, feeSpeedOptionsOf } from '@/common/FeeSpeedPicker'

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
  const { chain, scope } = useLightningRouteChain()
  const { format } = useMsatFormat()
  const lightningErrorMessage = useLightningErrorMessage()
  const sendErrorMessage = useSendErrorMessage()
  const topUp = useMutation(lightningMutations.topUp(scope))
  const [speed, setSpeed] = useState<FeeSpeed>(DEFAULT_FEE_SPEED)

  const { asset, input, review } = reviewed
  const quote =
    review.quotes.find(candidate => candidate.speed === speed) ??
    review.quotes[review.quotes.length - 1]
  const sent = { ...input, fee: quote }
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
      chain={chain}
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
        value={quote.speed}
        options={feeSpeedOptionsOf(review.quotes)}
        isDisabled={topUp.isPending || outcomeUnknown}
        onChange={setSpeed}
      />
    </ReviewPage>
  )
}
