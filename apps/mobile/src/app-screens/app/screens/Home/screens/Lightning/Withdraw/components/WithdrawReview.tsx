import { isLightningError, isLightningOutcomeUnknown, type NodeFeeRate } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Alert, ListGroup } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations } from '@/api/modules/lightning'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { ReviewPage } from '@/app-screens/app/screens/Home/components/ReviewPage'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { FeeBalanceRow } from '@/app-screens/app/screens/Home/screens/Lightning/components/FeeBalanceRow'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import {
  DEFAULT_NODE_FEE_RATE,
  NodeFeeRatePicker,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/NodeFeeRatePicker'
import { DetailRow } from '@/common/DetailRow'
import { UiText } from '@/ui/UiText'

import type { InspectedWithdrawal } from './WithdrawForm'

/** A withdrawal the node reviewed, ready to send once. */
export type ReviewedWithdrawal = Omit<InspectedWithdrawal, 'draft'>

type Props = {
  reviewed: ReviewedWithdrawal
  onBack: () => void
  onSent: (txid: string) => void
}

/**
 * What the withdrawal takes from the node, at which fee rate (native asset) or
 * with which fee balance (issued assets), and the withdrawal itself. Max sends
 * everything; while the node has channels CLN keeps its emergency reserve back.
 */
export function WithdrawReview({ reviewed, onBack, onSent }: Props) {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()
  const { format } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()
  const withdraw = useMutation(lightningMutations.withdraw(scope))
  const [feeRate, setFeeRate] = useState<NodeFeeRate>(DEFAULT_NODE_FEE_RATE)

  const { row, input, review } = reviewed
  const { asset } = row
  const isAll = typeof input.amount !== 'string'
  const available = BigInt(review.available)
  const reserve = review.reserve === null ? 0n : BigInt(review.reserve)
  // What leaves the node: the amount, or with Max all it can send, the reserve aside.
  const sent = typeof input.amount === 'string' ? BigInt(input.amount) : available - reserve
  const isUnconfirmed = sent > available
  const isFeeBalanceShort = review.feeBalance !== null && BigInt(review.feeBalance) <= 0n
  const withdrawal = { ...input, ...(asset.isNative && { feeRate }) }
  const idempotencyKey = useIdempotencyKey(withdrawal)
  const outcomeUnknown = isLightningOutcomeUnknown(withdraw.error)

  const failure = (() => {
    if (!withdraw.error) return null
    if (isLightningError(withdraw.error, 'invalid-state')) {
      return t('Sending an asset needs a fee balance. Top it up first.')
    }

    return errorMessage.ofError(withdraw.error, t("Couldn't withdraw. Try again."))
  })()

  return (
    <ReviewPage
      chain={chain}
      title={t('Withdraw {{amount}}', { amount: format(sent.toString(), asset) })}
      description={t('From your Lightning node to your wallet.')}
      confirmLabel={t('Withdraw')}
      pendingLabel={t('Sending…')}
      onConfirm={() =>
        withdraw.mutate(
          { ...withdrawal, idempotencyKey },
          { onSuccess: ({ txid }) => onSent(txid) },
        )
      }
      isConfirmDisabled={isUnconfirmed || isFeeBalanceShort || sent <= 0n}
      isPending={withdraw.isPending}
      outcomeUnknown={outcomeUnknown}
      failure={failure}
      onBack={onBack}
    >
      <ListGroup>
        <DetailRow label={t('Confirmed on node')} value={format(review.available, asset)} />
        {isAll && review.reserve !== null && (
          <DetailRow label={t('Emergency reserve')} value={format(review.reserve, asset)} />
        )}
      </ListGroup>

      {isAll && review.reserve !== null && (
        <UiText variant='body-small' className='text-muted'>
          {t(
            'While your node has channels, it keeps {{reserve}} on chain to close them safely in an emergency. Max withdraws everything else.',
            { reserve: format(review.reserve, asset) },
          )}
        </UiText>
      )}

      {isUnconfirmed && (
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>
              {t(
                'Only {{amount}} is confirmed on your node. Wait for the rest, or withdraw less.',
                {
                  amount: format(review.available, asset),
                },
              )}
            </Alert.Title>
          </Alert.Content>
        </Alert>
      )}

      {asset.isNative && (
        <NodeFeeRatePicker
          value={feeRate}
          isDisabled={withdraw.isPending || outcomeUnknown}
          onChange={setFeeRate}
        />
      )}

      {!asset.isNative && <FeeBalanceRow showsTopUp={false} />}
    </ReviewPage>
  )
}
