import { zodResolver } from '@hookform/resolvers/zod'
import type { Msat } from '@repo/wallet-core'
import { Stack } from 'expo-router'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { RecipientEntry } from '@/app-screens/app/components/RecipientEntry'
import { recipientText } from '@/app-screens/app/components/RecipientTextArea'
import { useReadRecipient } from '@/app-screens/app/hooks/use-read-recipient'
import { AssetIcon } from '@/common/AssetIcon'
import { baseUnitsToMsat } from '@/common/lightning/msat-units'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

const formSchema = z.object({ recipient: z.string() })

type Props = {
  asset: LightningDisplayAsset
  sendable: Msat
  /** As entered, when the person comes back to change it. */
  text: string
  /** `amount`: the one a payment link asks for. */
  onRead: (request: { address: string; amount: Msat | null }, text: string) => void
}

/** To whom the node sends. A pasted or scanned address goes on by itself, as in Send. */
export function RecipientStep({ asset, sendable, text, onRead }: Props) {
  const { t } = useTranslation()
  const lightningChain = useLightningRouteChain()
  const readRecipient = useReadRecipient()
  const { format } = useMsatFormat()
  const {
    control,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { isSubmitting },
  } = useForm({ resolver: zodResolver(formSchema), defaultValues: { recipient: text } })
  const recipient = useWatch({ control, name: 'recipient' })

  const onSubmit = handleSubmit(async values => {
    const reading = await readRecipient(lightningChain, values.recipient)

    if ('issue' in reading) {
      setError('recipient', { message: reading.issue })

      return
    }

    const { address, amount, assetId } = reading.request

    if (assetId !== undefined && assetId !== asset.assetId) {
      setError('recipient', { message: t('This payment link asks for another asset.') })

      return
    }

    onRead(
      { address, amount: amount === undefined ? null : baseUnitsToMsat(amount) },
      values.recipient,
    )
  })

  const take = (taken: string) => {
    setValue('recipient', recipientText(taken))
    clearErrors('recipient')
    void onSubmit()
  }

  return (
    <ActionPage
      className='gap-5'
      actions={
        recipient !== '' && (
          <UiButtonPending
            size='lg'
            isPending={isSubmitting}
            pendingLabel={t('Checking…')}
            onPress={() => void onSubmit()}
          >
            {t('Continue')}
          </UiButtonPending>
        )
      }
    >
      <Stack.Screen options={{ gestureEnabled: true, headerBackVisible: true }} />

      <View className='gap-1.5'>
        <View className='flex-row items-center justify-center gap-2'>
          <AssetIcon assetId={asset.assetId} size={28} />
          <UiText variant='title-medium'>{asset.symbol}</UiText>
          <UiText variant='body-large' className='text-muted shrink' numberOfLines={1}>
            {asset.name}
          </UiText>
        </View>
        <UiText variant='body-medium' className='text-muted text-center' numberOfLines={1}>
          {t('Free on your node: {{amount}}', { amount: format(sendable, asset) })}
        </UiText>
      </View>

      <Controller
        control={control}
        name='recipient'
        render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
          <RecipientEntry
            ref={ref}
            title={t('Recipient')}
            placeholder={t('Address')}
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            onTake={take}
            error={error?.message}
            isDisabled={isSubmitting}
          />
        )}
      />
    </ActionPage>
  )
}
