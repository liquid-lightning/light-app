import {
  DEFAULT_FEE_SPEED,
  type FeeSpeed,
  type InspectTransferInput,
  type TransferQuote,
  type TransferReview,
} from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { router, Stack } from 'expo-router'
import { Alert, Button } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { walletMutations } from '@/api/modules/wallet'
import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useStepBack } from '@/app-screens/app/hooks/use-step-back'
import {
  isOutcomeUnknown,
  useSendErrorMessage,
} from '@/app-screens/app/screens/Home/hooks/use-send-error-message'
import { useTransferAmount } from '@/app-screens/app/screens/Home/screens/Send/hooks/use-transfer-amount'
import { AssetIcon } from '@/common/AssetIcon'
import { shownAssetId } from '@/common/chain-families'
import { CopyFactRow } from '@/common/CopyFactRow'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import { feeSpeedOptionsOf } from '@/common/FeeSpeedPicker'
import { FeeSpeedRow } from '@/common/FeeSpeedRow'
import { MoneyHead } from '@/common/MoneyHead'
import { TransferRecipient } from '@/common/TransferRecipient'
import UiButtonPending from '@/ui/UiButton/pending'

import type { ChainTarget } from '../../chain-target'

/** A quoted transfer to confirm. */
export type ReviewedTransfer = {
  target: ChainTarget
  input: InspectTransferInput
  review: TransferReview
  /** One per quote, so it is sent at most once. */
  idempotencyKey: string
}

type Props = {
  reviewed: ReviewedTransfer
  onBack: () => void
  onSent: (result: { txid: string; quote: TransferQuote }) => void
}

/** The transfer as it would go out, how fast, and the send itself. */
export function SendReview({ reviewed, onBack, onSent }: Props) {
  const { t } = useTranslation()
  const amounts = useTransferAmount()
  const errorMessage = useSendErrorMessage()
  const send = useMutation(walletMutations.sendTransfer())
  const [speed, setSpeed] = useState<FeeSpeed>(DEFAULT_FEE_SPEED)

  const { target, input, review, idempotencyKey } = reviewed
  const { asset, feeAsset, scopedChain } = target
  const { chain, scope } = scopedChain
  const quote =
    review.quotes.find(candidate => candidate.speed === speed) ??
    review.quotes[review.quotes.length - 1]
  const assetIdText = asset.isNative ? null : shownAssetId(chain, asset.assetId)
  // Sending again rebroadcasts the same transaction, whatever speed is picked then.
  const outcomeUnknown = isOutcomeUnknown(send.error)
  const sendLabel = outcomeUnknown
    ? t('Try again')
    : t('Send {{amount}}', { amount: amounts.text(asset, quote.amount) })

  // Leaving mid-send is blocked; otherwise any way back returns to the amount. After a broadcast
  // whose outcome is unknown the amount is no longer offered: a new review would get a new
  // idempotency key and could pay twice, so only a retry (same transaction) or leaving remains.
  useStepBack({
    isActive: send.isPending || !outcomeUnknown,
    onBack: send.isPending ? null : onBack,
  })

  const confirm = () => {
    send.mutate(
      {
        scope,
        input: { ...input, fee: quote, idempotencyKey },
        quote,
        assetId: asset.assetId,
      },
      { onSuccess: ({ txid }) => onSent({ txid, quote }) },
    )
  }

  return (
    <ActionPage
      notice={(() => {
        if (outcomeUnknown) {
          return (
            <Alert status='warning'>
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{t('The transfer may have been sent')}</Alert.Title>
                <Alert.Description>
                  {t('Check your activity, or try again: it will not be paid twice.')}
                </Alert.Description>
              </Alert.Content>
            </Alert>
          )
        }

        return send.error && <MutationErrorAlert message={errorMessage('send', send.error)} />
      })()}
      actions={
        <>
          <UiButtonPending
            size='lg'
            isPending={send.isPending}
            pendingLabel={t('Sending…')}
            onPress={confirm}
          >
            {sendLabel}
          </UiButtonPending>
          {outcomeUnknown && (
            <Button
              size='lg'
              variant='tertiary'
              isDisabled={send.isPending}
              onPress={() =>
                router.replace({
                  pathname: '/asset',
                  params: { assetId: asset.assetId, tab: 'activity' },
                })
              }
            >
              {t('View activity')}
            </Button>
          )}
        </>
      }
    >
      <Stack.Screen
        options={{
          title: t('Review'),
          gestureEnabled: false,
          headerBackVisible: !send.isPending,
        }}
      />

      <MoneyHead
        mark={<AssetIcon assetId={asset.assetId} size={60} />}
        label={t('You send')}
        amount={amounts.parts(asset, quote.amount)}
      />

      <TransferRecipient recipient={review.recipient} />

      <DetailList>
        <DetailRow label={t('Network')} value={chain.name} />
        <DetailRow label={t('Network fee')} value={amounts.text(feeAsset, quote.fee)} />
        <FeeSpeedRow
          options={feeSpeedOptionsOf(review.quotes)}
          value={quote.speed}
          isDisabled={send.isPending || outcomeUnknown}
          onChange={setSpeed}
        />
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
