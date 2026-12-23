import { useMutation, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { createIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { LightningScreen } from '@/app-screens/app/components/LightningScreen'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { MoveForm } from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveForm'
import { MoveLoader } from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveLoader'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { emitter } from '@/core'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

// About what one issued-asset channel and a few sends take.
const DEFAULT_TOP_UP_MSAT = '5000000'

/** The node's fee balance, which pays issued assets' network fees, topped up from the node's coin. */
export default function FeeBalance() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Top up the fee balance')}>
      <MoveLoader>{({ native }) => <FeeBalanceForm native={native} />}</MoveLoader>
    </LightningScreen>
  )
}

function FeeBalanceForm({ native }: { native: LightningDisplayAsset }) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const { format } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()
  const topUp = useMutation(lightningMutations.topUpFeeBalance(scope))
  const balance = useQuery(lightningQueries.feeBalance(scope)).data?.balance
  const review = useQuery(
    lightningQueries.withdrawReview(scope, { amount: { all: true }, assetId: native.assetId }),
  )
  // One submission's key; a failed start moved nothing, so the next one is a new move.
  const [operationId, setOperationId] = useState(createIdempotencyKey)

  if (!review.data && review.isError) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't read your node")}
          description={t('Something went wrong while reading the node. Try again.')}
          onRetry={() => void review.refetch()}
          isRetrying={review.isFetching}
        />
      </UiPage>
    )
  }

  return (
    <MoveForm
      asset={native}
      availableLabel={t('Free on your node')}
      available={review.data?.free}
      defaultAmount={DEFAULT_TOP_UP_MSAT}
      renderReview={() => (
        <UiText variant='body-small' className='text-muted'>
          {t('It pays the network fees of your other assets on the node.')}
          {balance !== undefined &&
            ` ${t('It has {{amount}} now.', { amount: format(balance, native) })}`}
        </UiText>
      )}
      submitLabel={t('Top up')}
      onSubmit={amount => {
        // Never everything: `takesAll` is off here.
        if (typeof amount !== 'string') return

        topUp.mutate(
          { amount, operationId },
          {
            onError: () => setOperationId(createIdempotencyKey()),
            onSuccess: () => {
              void emitter.emit('success', { message: t('On its way to the fee balance') })
              router.back()
            },
          },
        )
      }}
      isPending={topUp.isPending}
      failure={
        topUp.error &&
        errorMessage.ofError(topUp.error, t("Couldn't top up the fee balance. Try again."))
      }
    />
  )
}
