import { zodResolver } from '@hookform/resolvers/zod'
import type { Holding, PayableRequest } from '@repo/wallet-core'
import { Stack } from 'expo-router'
import { FieldError, TextField } from 'heroui-native'
import { useEffect, useEffectEvent } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import type { ScopedChain } from '@/api/modules/wallet'
import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { PasteOrScan } from '@/app-screens/app/components/PasteOrScan'
import { recipientText, RecipientTextArea } from '@/app-screens/app/components/RecipientTextArea'
import { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import { AssetSelect } from '@/app-screens/app/screens/Home/components/AssetSelect'
import { AssetTrigger } from '@/app-screens/app/screens/Home/components/AssetTrigger'
import { isOnlyOnLightning } from '@/app-screens/app/screens/Home/holdings'
import { useAssetOption } from '@/app-screens/app/screens/Home/hooks/use-asset-option'
import { useFormatAmount } from '@/app-screens/app/screens/Home/hooks/use-format-amount'
import { useReadTarget } from '@/app-screens/app/screens/Home/hooks/use-read-target'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

const formSchema = z.object({ assetId: z.string(), recipient: z.string() })

export type RecipientDraft = z.infer<typeof formSchema>

type Props = {
  /** The account's holdings, each network's native asset first; never empty. */
  assets: readonly [Holding, ...Holding[]]
  scopedChainOf: (holding: Holding) => ScopedChain
  draft: RecipientDraft
  /** The draft was read elsewhere (scanned) and only passes through here. */
  continuesOnMount: boolean
  onAddress: (
    target: { holding: Holding; address: string; amount: string | undefined },
    draft: RecipientDraft,
  ) => void
  onLightningRequest: (
    target: { request: PayableRequest; lightningChain: ScopedChain },
    draft: RecipientDraft,
  ) => void
}

/**
 * What to send and to whom. A pasted or scanned recipient goes on by itself; the text says which
 * network it is on, whichever asset is picked, and a payment link its asset and amount.
 */
export function RecipientStep({
  assets,
  scopedChainOf,
  draft,
  continuesOnMount,
  onAddress,
  onLightningRequest,
}: Props) {
  const { t } = useTranslation()
  const readTarget = useReadTarget(assets)
  const amounts = useFormatAmount()
  const assetOptionOf = useAssetOption()
  const {
    control,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { isSubmitting },
  } = useForm({ resolver: zodResolver(formSchema), defaultValues: draft })
  const [assetId, recipient] = useWatch({ control, name: ['assetId', 'recipient'] })
  const holding = assets.find(candidate => candidate.assetId === assetId) ?? assets[0]
  const isLightningOn = useLightningChains().some(({ isEnabled }) => isEnabled)

  const onSubmit = handleSubmit(async values => {
    const target = await readTarget(holding, values.recipient)

    switch (target.rail) {
      case null:
        setError('recipient', { message: target.issue })

        return
      case 'lightning':
        onLightningRequest(target, values)

        return
      case 'chain':
        onAddress(target, { ...values, assetId: target.holding.assetId })
    }
  })

  const take = (text: string) => {
    setValue('recipient', recipientText(text))
    clearErrors('recipient')
    void onSubmit()
  }

  // Nothing on this page was pressed: the scanner handed the recipient over with the navigation.
  const continueOnMount = useEffectEvent(() => {
    if (continuesOnMount) void onSubmit()
  })

  useEffect(() => continueOnMount(), [])

  const placeholder = (() => {
    if (isOnlyOnLightning(holding)) return t('Lightning invoice')

    return isLightningOn ? t('Address or Lightning invoice') : t('Address')
  })()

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
      <Stack.Screen options={{ title: t('Send'), gestureEnabled: true, headerBackVisible: true }} />

      <View>
        <AssetSelect
          assets={assets.map(asset => assetOptionOf(asset, scopedChainOf(asset).chain))}
          value={holding.assetId}
          onChange={next => {
            setValue('assetId', next)
            clearErrors('recipient')
          }}
        >
          {openList => (
            <AssetTrigger holding={holding} onPress={openList} isDisabled={isSubmitting} />
          )}
        </AssetSelect>
        <UiText variant='body-medium' className='text-muted text-center' numberOfLines={1}>
          {t('Balance: {{amount}}', {
            amount: `${amounts.format(holding.total, holding)} ${amounts.unitOf(holding)}`,
          })}
        </UiText>
      </View>

      <View className='gap-3'>
        <UiText variant='headline-small'>{t('Recipient')}</UiText>
        <Controller
          control={control}
          name='recipient'
          render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
            <TextField isDisabled={isSubmitting} isInvalid={!!error}>
              <RecipientTextArea
                ref={ref}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder={placeholder}
                accessibilityLabel={t('Recipient')}
              />
              <FieldError>{error?.message}</FieldError>
            </TextField>
          )}
        />
        <PasteOrScan isDisabled={isSubmitting} onTake={take} />
      </View>
    </ActionPage>
  )
}
