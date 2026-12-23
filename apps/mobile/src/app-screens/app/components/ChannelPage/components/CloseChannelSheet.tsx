import type { LightningChannel, LightningScope } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  BottomSheet,
  type BottomSheetRef,
  Button,
  ControlField,
  Description,
  Label,
} from 'heroui-native'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { type MsatDisplayAsset, useMsatFormat } from '@/common/lightning/use-msat-format'
import UiButtonPending from '@/ui/UiButton/pending'

type Props = {
  /** Setting it mounts the sheet, which presents itself; it closes itself and reports it. */
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  scope: LightningScope
  channel: LightningChannel
  /** The channel's name on its page. */
  name: string
  asset: MsatDisplayAsset
  /** What the network fees are paid in; unknown until the node's assets are read. */
  native: MsatDisplayAsset | undefined
}

/**
 * Asks before a channel closes, and whether its money then goes on to the wallet: on unless
 * switched off, since a close alone leaves it on the node.
 */
export function CloseChannelSheet({ isOpen, onOpenChange, channel, ...rest }: Props) {
  const sheetRef = useRef<BottomSheetRef>(null)
  const [isBusy, setIsBusy] = useState(false)

  if (!isOpen) return null

  return (
    <BottomSheet
      ref={sheetRef}
      initialDetentIndex={0}
      // A close under way is not abandoned halfway by a swipe.
      dismissible={!isBusy}
      onDidDismiss={() => onOpenChange(false)}
    >
      <BottomSheet.Content>
        <BottomSheet.Body>
          <CloseChannelForm
            {...rest}
            channel={channel}
            onBusyChange={setIsBusy}
            onDone={() => {
              // The page under it may already have left, and the sheet with it.
              sheetRef.current?.dismiss().catch(() => {})
            }}
          />
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  )
}

type FormProps = Omit<Props, 'isOpen' | 'onOpenChange'> & {
  onBusyChange: (isBusy: boolean) => void
  onDone: () => void
}

function CloseChannelForm({
  scope,
  channel,
  name,
  asset,
  native,
  onBusyChange,
  onDone,
}: FormProps) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()
  const [toWallet, setToWallet] = useState(true)
  const review = useQuery(lightningQueries.closeReview(scope, channel.id)).data
  const close = useMutation(lightningMutations.closeChannel(scope))
  const input = { channelId: channel.id, toWallet }
  const operationId = useIdempotencyKey(input)

  const feeOf = (msat: string | null | undefined) =>
    msat && native ? format(msat, native, { hideable: false }) : null
  const withdrawFee = feeOf(review?.withdrawFee)
  const feeBalanceTopUp = feeOf(review?.feeBalanceTopUp?.amount)

  const run = () => {
    onBusyChange(true)
    close.mutate(
      { ...input, operationId },
      { onSuccess: onDone, onSettled: () => onBusyChange(false) },
    )
  }

  return (
    <View className='gap-5'>
      <View className='gap-1.5'>
        <BottomSheet.Title>{t('Close {{name}}?', { name })}</BottomSheet.Title>
        <BottomSheet.Description>
          {t(
            "You won't be able to use this channel anymore. {{amount}} will go to your node, minus the network fee.",
            {
              amount: format(channel.ours, asset, { hideable: false }),
            },
          )}
        </BottomSheet.Description>
      </View>

      <ControlField
        isSelected={toWallet}
        onSelectedChange={setToWallet}
        isDisabled={close.isPending}
        className='bg-default rounded-3xl p-4'
      >
        <View className='flex-1'>
          <Label>{t('Then move it to your wallet')}</Label>
          <Description>
            {withdrawFee === null
              ? t('A second step')
              : t('A second step, network fee about {{fee}}', { fee: withdrawFee })}
          </Description>
          {toWallet && feeBalanceTopUp !== null && (
            <Description>
              {t('{{amount}} goes to the fee balance first, to pay for it.', {
                amount: feeBalanceTopUp,
              })}
            </Description>
          )}
        </View>
        <ControlField.Indicator />
      </ControlField>

      {close.error && (
        <MutationErrorAlert
          message={errorMessage.ofError(close.error, t("Couldn't close the channel. Try again."))}
        />
      )}

      <View className='gap-2'>
        <UiButtonPending
          variant='danger'
          size='lg'
          isPending={close.isPending}
          pendingLabel={t('Closing…')}
          onPress={run}
        >
          {toWallet ? t('Close and move to wallet') : t('Close channel')}
        </UiButtonPending>
        <Button variant='ghost' isDisabled={close.isPending} onPress={onDone}>
          {t('Cancel')}
        </Button>
      </View>
    </View>
  )
}
