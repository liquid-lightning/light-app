import { DEFAULT_FEE_SPEED, type FeeSpeed, type TransferQuote } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Stack, usePreventRemove } from 'expo-router'
import { Button, ListGroup, Separator } from 'heroui-native'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useWalletSelection, walletMutations } from '@/api/modules/wallet'
import { MutationErrorAlert } from '@/app-screens/app/screens/Home/components/MutationErrorAlert'
import {
  isOutcomeUnknown,
  useSendErrorMessage,
} from '@/app-screens/app/screens/Home/hooks/use-send-error-message'
import type { InspectedTransfer } from '@/app-screens/app/screens/Home/screens/Send/components/SendForm'
import { useShownAsset } from '@/app-screens/app/screens/Home/screens/Send/hooks/use-shown-asset'
import { shownAssetId } from '@/common/chain-families'
import { FeeSpeedPicker, feeSpeedOptionsOf } from '@/common/FeeSpeedPicker'
import { TransferRecipient } from '@/common/TransferRecipient'
import UiAccordionSection from '@/ui/UiAccordion/section'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

import { BalanceChanges } from '../BalanceChanges'

/** A transfer the core quoted, ready to send once at the chosen speed. */
export type ReviewedTransfer = Omit<InspectedTransfer, 'draft'> & {
  /** One per quoted transfer: sending again with it never pays twice. */
  idempotencyKey: string
}

type Props = {
  reviewed: ReviewedTransfer
  onBack: () => void
  onSent: (sent: { txid: string; quote: TransferQuote }) => void
}

/** The transfer as it would go out, its fee speed, and the send itself. */
export function SendReview({ reviewed, onBack, onSent }: Props) {
  const { t } = useTranslation()
  const { accountGroup } = useWalletSelection()
  const shown = useShownAsset()
  const errorMessage = useSendErrorMessage()
  const send = useMutation(walletMutations.sendTransfer())
  const [speed, setSpeed] = useState<FeeSpeed>(DEFAULT_FEE_SPEED)

  const { asset, feeAsset, scopedChain, input, review, idempotencyKey } = reviewed
  const { chain, scope } = scopedChain
  const quote =
    review.quotes.find(candidate => candidate.speed === speed) ??
    review.quotes[review.quotes.length - 1]
  const detailAssets = asset.assetId === feeAsset.assetId ? [asset] : [asset, feeAsset]
  // Sending again rebroadcasts the same transaction, whatever speed is picked then.
  const outcomeUnknown = isOutcomeUnknown(send.error)

  // Leaving mid-send is blocked; otherwise any way back returns to the form with
  // its draft. After a broadcast whose outcome is unknown the form is no longer
  // offered: a new review would get a new idempotency key and could pay twice,
  // so only a retry (same transaction) or leaving Send remains.
  usePreventRemove(send.isPending || !outcomeUnknown, () => {
    if (!send.isPending) onBack()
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
    <UiPage
      isKeyboardAware
      footer={
        <View className='flex-row gap-3'>
          <Button
            variant='secondary'
            className='flex-1'
            isDisabled={send.isPending || outcomeUnknown}
            onPress={onBack}
          >
            {t('Back')}
          </Button>
          <UiButtonPending
            className='flex-1'
            isPending={send.isPending}
            pendingLabel={t('Sending…')}
            onPress={confirm}
          >
            {t('Send')}
          </UiButtonPending>
        </View>
      }
    >
      <Stack.Screen options={{ gestureEnabled: false, headerBackVisible: !send.isPending }} />

      <View className='gap-1'>
        <UiText variant='body-medium' className='text-muted'>
          {t('Account: {{account}} • {{network}}', {
            account: accountGroup.name,
            network: chain.name,
          })}
        </UiText>
        <UiText variant='headline-small'>
          {t('Send {{amount}}', { amount: shown.amountWithLabel(asset, quote.amount) })}
        </UiText>
      </View>

      <BalanceChanges
        asset={asset}
        feeAsset={feeAsset}
        amount={quote.amount}
        fee={quote.fee}
        showsPurpose
      />

      <TransferRecipient recipient={review.recipient} />

      <FeeSpeedPicker
        value={quote.speed}
        options={feeSpeedOptionsOf(review.quotes)}
        isDisabled={send.isPending || outcomeUnknown}
        onChange={setSpeed}
      />

      <UiAccordionSection defaultOpen>
        <UiAccordionSection.Trigger title={t('Details')} />
        <UiAccordionSection.Content className='gap-2'>
          <UiText variant='body-medium' className='text-muted'>
            {t('Assets')}
          </UiText>
          <ListGroup>
            {detailAssets.map((detailAsset, index) => {
              const assetIdText = shownAssetId(chain, detailAsset.assetId)

              return (
                <Fragment key={detailAsset.assetId}>
                  {index > 0 && <Separator />}
                  <ListGroup.Item>
                    <ListGroup.ItemContent>
                      <ListGroup.ItemTitle>{detailAsset.symbol}</ListGroup.ItemTitle>
                      {assetIdText !== null && (
                        <ListGroup.ItemDescription selectable>
                          {assetIdText}
                        </ListGroup.ItemDescription>
                      )}
                    </ListGroup.ItemContent>
                  </ListGroup.Item>
                </Fragment>
              )
            })}
          </ListGroup>
        </UiAccordionSection.Content>
      </UiAccordionSection>

      {send.error && <MutationErrorAlert message={errorMessage('send', send.error)} />}
    </UiPage>
  )
}
