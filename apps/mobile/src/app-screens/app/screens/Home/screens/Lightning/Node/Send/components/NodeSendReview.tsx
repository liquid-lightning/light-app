import { isLightningOutcomeUnknown, type NodeFeeRate } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { router, Stack } from 'expo-router'
import { Alert, Button } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations } from '@/api/modules/lightning'
import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useStepBack } from '@/app-screens/app/hooks/use-step-back'
import { AssetIcon } from '@/common/AssetIcon'
import { shownAssetId } from '@/common/chain-families'
import { CopyFactRow } from '@/common/CopyFactRow'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { MoneyHead } from '@/common/MoneyHead'
import { RecipientWell } from '@/common/RecipientWell'
import UiButtonPending from '@/ui/UiButton/pending'

import type { NodeSendMove } from '../node-send'
import { DEFAULT_NODE_FEE_RATE, FeeRateRow } from './FeeRateRow'

type Props = {
  asset: LightningDisplayAsset
  native: LightningDisplayAsset
  move: NodeSendMove
  onBack: () => void
  onSent: (txid: string) => void
}

/** The send from the node as it would go out, how fast, and the send itself. */
export function NodeSendReview({ asset, native, move, onBack, onSent }: Props) {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()
  const { format, unitLabel } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()
  const send = useMutation(lightningMutations.nodeSend(scope))
  const [feeRate, setFeeRate] = useState<NodeFeeRate>(DEFAULT_NODE_FEE_RATE)

  const input = {
    assetId: asset.assetId,
    address: move.address,
    amount: move.amount,
    // An issued asset goes at the node's own rate.
    ...(asset.isNative && { feeRate }),
  }
  const idempotencyKey = useIdempotencyKey(input)
  // The money may have left. A new review would get a new key and could send it twice, so only
  // leaving remains: no send, no way back to the amount.
  const outcomeUnknown = isLightningOutcomeUnknown(send.error)
  const leaveBy = useStepBack({ onBack: send.isPending || outcomeUnknown ? null : onBack })
  const amountText = format(move.arrives, asset, { hideable: false })
  const isAbout = typeof move.amount !== 'string'
  const assetIdText = asset.isNative ? null : shownAssetId(chain, asset.assetId)

  return (
    <ActionPage
      notice={(() => {
        if (outcomeUnknown) {
          return (
            <Alert status='warning'>
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{t('This may have been sent')}</Alert.Title>
                <Alert.Description>
                  {t('Check your activity to see whether it went through before you try again.')}
                </Alert.Description>
              </Alert.Content>
            </Alert>
          )
        }

        return (
          send.error && (
            <MutationErrorAlert
              message={errorMessage.ofError(
                send.error,
                t("Couldn't send from the node. Try again."),
              )}
            />
          )
        )
      })()}
      actions={(() => {
        if (outcomeUnknown) {
          return (
            <Button
              size='lg'
              variant='tertiary'
              onPress={() =>
                leaveBy(() =>
                  router.dismissTo({
                    pathname: '/asset',
                    params: { assetId: asset.assetId, tab: 'activity' },
                  }),
                )
              }
            >
              {t('View activity')}
            </Button>
          )
        }

        return (
          <UiButtonPending
            size='lg'
            isPending={send.isPending}
            pendingLabel={t('Sending…')}
            onPress={() =>
              send.mutate({ ...input, idempotencyKey }, { onSuccess: ({ txid }) => onSent(txid) })
            }
          >
            {isAbout
              ? t('Send ≈ {{amount}}', { amount: amountText })
              : t('Send {{amount}}', { amount: amountText })}
          </UiButtonPending>
        )
      })()}
    >
      <Stack.Screen
        options={{
          gestureEnabled: false,
          headerBackVisible: !send.isPending && !outcomeUnknown,
        }}
      />

      <MoneyHead
        mark={<AssetIcon assetId={asset.assetId} size={60} />}
        label={t('You send')}
        amount={{
          value: `${isAbout ? '≈ ' : ''}${format(move.arrives, asset, { bare: true, hideable: false })}`,
          unit: unitLabel(asset),
        }}
      />

      <RecipientWell address={move.address} />

      <DetailList>
        <DetailRow label={t('From')} value={t('Your node')} />
        <DetailRow label={t('Network')} value={chain.name} />
        {move.fee !== null && (
          <DetailRow
            label={t('Network fee')}
            value={t('≈ {{amount}}', { amount: format(move.fee, native, { hideable: false }) })}
          />
        )}
        {asset.isNative && (
          <FeeRateRow
            value={feeRate}
            isDisabled={send.isPending || outcomeUnknown}
            onChange={setFeeRate}
          />
        )}
        {assetIdText !== null && (
          <CopyFactRow
            label={t('Asset ID')}
            value={assetIdText}
            copiedMessage={t('Asset ID copied')}
          />
        )}
      </DetailList>
    </ActionPage>
  )
}
