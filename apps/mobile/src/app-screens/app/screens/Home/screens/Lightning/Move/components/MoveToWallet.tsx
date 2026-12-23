import { useMutation, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { createIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { MoveForm } from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveForm'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { emitter } from '@/core'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'

import { MoveNote } from './MoveNote'

type Props = {
  asset: LightningDisplayAsset
  /** What pays the network fee. */
  native: LightningDisplayAsset
}

/** What is free on the node, back to the wallet; the reserve stays while a channel is open. */
export function MoveToWallet({ asset, native }: Props) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const { format } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()
  const withdraw = useMutation(lightningMutations.withdraw(scope))
  // One submission's key; a failed start moved nothing, so the next one is a new move.
  const [operationId, setOperationId] = useState(createIdempotencyKey)
  // The review does not hang on the amount: what is free, the fee and the reserve are the node's.
  const review = useQuery(
    lightningQueries.withdrawReview(scope, { amount: { all: true }, assetId: asset.assetId }),
  )
  const { data } = review

  if (!data && review.isError) {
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

  const extra = (() => {
    if (data?.reserve) return t('The reserve stays on your node.')
    if (data?.feeBalanceTopUp) {
      return t('{{amount}} goes to the fee balance first, to pay for it.', {
        amount: format(data.feeBalanceTopUp.amount, native, { hideable: false }),
      })
    }

    return undefined
  })()

  return (
    <MoveForm
      asset={asset}
      availableLabel={t('Free on your node')}
      available={data?.free}
      takesAll
      renderReview={() => (
        <MoveNote
          text={t('From your node to your wallet')}
          steps={data?.feeBalanceTopUp ? 2 : 1}
          fee={data?.fee ?? null}
          feeAsset={native}
          extra={extra}
        />
      )}
      submitLabel={t('Move to wallet')}
      onSubmit={amount =>
        withdraw.mutate(
          { amount, assetId: asset.assetId, operationId },
          {
            onError: () => setOperationId(createIdempotencyKey()),
            onSuccess: () => {
              void emitter.emit('success', { message: t('On its way to your wallet') })
              router.back()
            },
          },
        )
      }
      isPending={withdraw.isPending}
      failure={
        withdraw.error &&
        errorMessage.ofError(withdraw.error, t("Couldn't move to your wallet. Try again."))
      }
    />
  )
}
