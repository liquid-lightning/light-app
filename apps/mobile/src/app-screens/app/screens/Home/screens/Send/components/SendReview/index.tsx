import {
  type InspectTransferInput,
  LIQUID_DEFAULT_TARGET_BLOCKS,
  type PortfolioAsset,
  type TransferQuote,
  type TransferReview,
} from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Stack, usePreventRemove } from 'expo-router'
import { Accordion, Alert, Button, ListGroup, Separator } from 'heroui-native'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletMutations } from '@/api/modules/wallet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import {
  isOutcomeUnknown,
  useSendErrorMessage,
} from '@/app-screens/app/screens/Home/screens/Send/hooks/use-send-error-message'
import { useShownAsset } from '@/app-screens/app/screens/Home/screens/Send/hooks/use-shown-asset'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

import { BalanceChanges } from '../BalanceChanges'
import { SendPage } from '../SendPage'
import { FeeSpeedPicker } from './components/FeeSpeedPicker'

// The address's ends, which people compare, stand out.
const ADDRESS_EDGE = 8

/** A transfer the core quoted, ready to send once at the chosen speed. */
export type ReviewedTransfer = {
  asset: PortfolioAsset
  input: InspectTransferInput
  review: TransferReview
  /** One per quoted transfer: sending again with it never pays twice. */
  idempotencyKey: string
}

type Props = {
  reviewed: ReviewedTransfer
  /** The asset fees are paid in. */
  nativeAsset: PortfolioAsset
  onBack: () => void
  onSent: (sent: { txid: string; quote: TransferQuote }) => void
}

/** The transfer as it would go out, its fee speed, and the send itself. */
export function SendReview({ reviewed, nativeAsset, onBack, onSent }: Props) {
  const { t } = useTranslation()
  const { accountGroup, chain, scope } = useHome()
  const shown = useShownAsset()
  const errorMessage = useSendErrorMessage()
  const send = useMutation(walletMutations.sendTransfer())
  const [targetBlocks, setTargetBlocks] = useState<number>(LIQUID_DEFAULT_TARGET_BLOCKS)

  const { asset, input, review, idempotencyKey } = reviewed
  const quote =
    review.quotes.find(candidate => candidate.targetBlocks === targetBlocks) ??
    review.quotes[review.quotes.length - 1]
  const address = review.recipientAddress
  const detailAssets = asset.rawAssetId === nativeAsset.rawAssetId ? [asset] : [asset, nativeAsset]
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
    const { feeRateSatsPerKvb, feeSats } = quote

    send.mutate(
      {
        scope,
        input: { ...input, fee: { feeRateSatsPerKvb, feeSats }, idempotencyKey },
        quote,
        rawAssetId: asset.rawAssetId,
      },
      { onSuccess: ({ txid }) => onSent({ txid, quote }) },
    )
  }

  return (
    <SendPage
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
            isDisabled={send.isPending}
            onPress={confirm}
          >
            {send.isPending ? t('Sending…') : t('Send')}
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
        <UiText variant='body-medium' className='text-muted'>
          {review.recipientConfidential
            ? t('To a confidential address.')
            : t('To an explicit address.')}
        </UiText>
      </View>

      <BalanceChanges
        asset={asset}
        feeAsset={nativeAsset}
        amountSats={quote.amount}
        feeSats={quote.feeSats}
        showsPurpose
      />

      <View className='gap-2'>
        <UiText variant='title-small'>{t('To')}</UiText>
        <ListGroup>
          <ListGroup.Item>
            <ListGroup.ItemContent>
              <UiText variant='body-medium' selectable>
                <UiText variant='body-medium' className='font-bold'>
                  {address.slice(0, ADDRESS_EDGE)}
                </UiText>
                <UiText variant='body-medium' className='text-muted'>
                  {address.slice(ADDRESS_EDGE, -ADDRESS_EDGE)}
                </UiText>
                <UiText variant='body-medium' className='font-bold'>
                  {address.slice(-ADDRESS_EDGE)}
                </UiText>
              </UiText>
            </ListGroup.ItemContent>
          </ListGroup.Item>
        </ListGroup>
      </View>

      {!review.recipientConfidential && (
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              {t(
                'This address is explicit. Anyone can see the amount and asset of this transfer on the Liquid network.',
              )}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      <FeeSpeedPicker
        value={quote.targetBlocks}
        quotes={review.quotes}
        isDisabled={send.isPending || outcomeUnknown}
        onChange={setTargetBlocks}
      />

      <Accordion selectionMode='single' defaultValue='details'>
        <Accordion.Item value='details'>
          <Accordion.Trigger>
            <UiText variant='title-small' className='flex-1'>
              {t('Details')}
            </UiText>
            <Accordion.Indicator />
          </Accordion.Trigger>
          <Accordion.Content className='gap-2'>
            <UiText variant='body-medium' className='text-muted'>
              {t('Assets')}
            </UiText>
            <ListGroup>
              {detailAssets.map((detailAsset, index) => (
                <Fragment key={detailAsset.rawAssetId}>
                  {index > 0 && <Separator />}
                  <ListGroup.Item>
                    <ListGroup.ItemContent>
                      <ListGroup.ItemTitle>{detailAsset.symbol}</ListGroup.ItemTitle>
                      <ListGroup.ItemDescription selectable>
                        {detailAsset.rawAssetId}
                      </ListGroup.ItemDescription>
                    </ListGroup.ItemContent>
                  </ListGroup.Item>
                </Fragment>
              ))}
            </ListGroup>
          </Accordion.Content>
        </Accordion.Item>
      </Accordion>

      {send.error && (
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{errorMessage('send', send.error)}</Alert.Title>
          </Alert.Content>
        </Alert>
      )}
    </SendPage>
  )
}
