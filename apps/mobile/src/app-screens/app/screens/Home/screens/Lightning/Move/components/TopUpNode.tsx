import { DEFAULT_FEE_SPEED, isLightningError, type Msat } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { createIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useSendErrorMessage } from '@/app-screens/app/screens/Home/hooks/use-send-error-message'
import {
  type MoveAmount,
  MoveForm,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveForm'
import { baseUnitsToMsat } from '@/common/lightning/msat-units'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { emitter } from '@/core'

import { MoveNote } from './MoveNote'

type Props = {
  asset: LightningDisplayAsset
  /** What pays the network fee. */
  native: LightningDisplayAsset
  /** What the wallet holds of the asset. */
  inWallet: Msat
}

/** Money from the wallet to the node, where channels open from. */
export function TopUpNode({ asset, native, inWallet }: Props) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const lightningError = useLightningErrorMessage()
  const sendError = useSendErrorMessage()
  const topUp = useMutation(lightningMutations.topUp(scope))
  // One submission's key; a failed start moved nothing, so the next one is a new move.
  const [operationId, setOperationId] = useState(createIdempotencyKey)

  const failure = (() => {
    if (!topUp.error) return null
    if (isLightningError(topUp.error)) {
      return lightningError.ofError(topUp.error, t("Couldn't send to your node. Try again."))
    }

    return sendError('send', topUp.error)
  })()

  return (
    <MoveForm
      asset={asset}
      availableLabel={t('In wallet')}
      available={inWallet}
      // The wallet's send-all drains the native asset only, its fee included.
      takesAll={asset.isNative}
      renderReview={amount => <TopUpNote amount={amount} asset={asset} native={native} />}
      submitLabel={t('Top up')}
      onSubmit={amount =>
        topUp.mutate(
          { amount, assetId: asset.assetId, operationId },
          {
            onError: () => setOperationId(createIdempotencyKey()),
            onSuccess: () => {
              void emitter.emit('success', { message: t('On its way to your node') })
              router.back()
            },
          },
        )
      }
      isPending={topUp.isPending}
      failure={failure}
    />
  )
}

function TopUpNote({
  amount,
  asset,
  native,
}: Omit<Props, 'inWallet'> & { amount: MoveAmount | null }) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const sendError = useSendErrorMessage()
  const review = useQuery({
    ...lightningQueries.topUpReview(scope, { amount: amount ?? '0', assetId: asset.assetId }),
    enabled: amount !== null,
  })
  const quote = review.data?.quotes.find(({ speed }) => speed === DEFAULT_FEE_SPEED)

  return (
    <MoveNote
      text={t('From your wallet to your node')}
      steps={1}
      fee={amount !== null && quote ? baseUnitsToMsat(quote.fee) : null}
      feeAsset={native}
      error={
        amount !== null && review.isError && !isLightningError(review.error)
          ? sendError('inspect', review.error)
          : undefined
      }
    />
  )
}
