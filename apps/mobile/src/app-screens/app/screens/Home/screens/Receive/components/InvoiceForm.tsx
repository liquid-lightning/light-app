import { zodResolver } from '@hookform/resolvers/zod'
import {
  type LightningInvoice,
  type LightningScope,
  MSAT_PER_BASE_UNIT,
  type Msat,
} from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Alert, Button, Input, Label, TextField } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { type ReactNode, useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { lightningMutations } from '@/api/modules/lightning'
import { AmountEntry } from '@/app-screens/app/components/AmountEntry'
import { DEFAULT_EXPIRY_SECS, ExpiryRow } from '@/app-screens/app/components/ExpiryRow'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useReadMsatAmount } from '@/app-screens/app/hooks/use-read-msat-amount'
import { DetailList } from '@/common/DetailList'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

type Props = {
  /** The page's way in and its network, over the amount. */
  header: ReactNode
  scope: LightningScope
  asset: LightningDisplayAsset
  /** The most the asset's channels can take in now. */
  canReceive: Msat
  onCreated: (invoice: LightningInvoice) => void
}

/** An invoice to be paid over Lightning: how much, what for, and for the native asset, how long. */
export function InvoiceForm({ header, scope, asset, canReceive, onCreated }: Props) {
  const { t } = useTranslation()
  const { format, parse } = useMsatFormat()
  const readAmount = useReadMsatAmount()
  const errorMessage = useLightningErrorMessage()
  const createInvoice = useMutation(lightningMutations.createInvoice(scope))

  const formSchema = useMemo(
    () =>
      z
        .object({
          amount: z.string(),
          description: z.string(),
          expirySecs: z.number(),
        })
        .superRefine(({ amount }, ctx) => {
          // Only a native invoice may leave the amount to the payer.
          if (asset.isNative && amount === '') return

          const { issue } = readAmount(amount, asset)

          if (issue !== null) ctx.addIssue({ code: 'custom', path: ['amount'], message: issue })
        }),
    [readAmount, asset],
  )

  const {
    control,
    handleSubmit,
    formState: { isValid, isSubmitting },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { amount: '', description: '', expirySecs: DEFAULT_EXPIRY_SECS },
  })

  const amountInput = useWatch({ control, name: 'amount' })
  const isPending = isSubmitting || createInvoice.isPending

  const asked = parse(amountInput, asset)
  const missing = asked === null ? 0n : BigInt(asked) - BigInt(canReceive)
  const isAboveReceivable = missing > 0n

  const onSubmit = handleSubmit(async values => {
    const amount = values.amount === '' ? null : parse(values.amount, asset)

    try {
      const invoice = await createInvoice.mutateAsync({
        assetId: asset.assetId,
        amount,
        description: values.description,
        // The term is the node's option, for a native invoice only.
        ...(asset.isNative && { options: { expirySecs: values.expirySecs } }),
      })

      onCreated(invoice)
    } catch {
      // The mutation's error state shows the failure.
    }
  })

  return (
    <Controller
      control={control}
      name='amount'
      render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
        <AmountEntry
          asset={asset}
          header={header}
          assetSlot={
            <View className='flex-row items-center gap-2'>
              <UiLucideIcon as={ZapIcon} size={18} className='text-accent' fill='currentColor' />
              <UiText variant='title-medium'>{t('Lightning invoice')}</UiText>
            </View>
          }
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          inputRef={ref}
          // An empty field has nothing wrong in it yet.
          error={value === '' ? undefined : error?.message}
          hasFields
          submitLabel={t('Create invoice')}
          pendingLabel={t('Creating…')}
          onSubmit={() => void onSubmit()}
          isPending={isPending}
          isSubmitDisabled={!isValid}
        >
          {(() => {
            const limit = t('You can receive up to {{amount}} over Lightning.', {
              amount: format(canReceive, asset),
            })

            if (!isAboveReceivable) {
              return (
                <View className='gap-0.5'>
                  <UiText variant='body-small' className='text-muted'>
                    {limit}
                  </UiText>
                  {asset.isNative && value === '' && (
                    <UiText variant='body-small' className='text-muted'>
                      {t('Leave the amount empty to let the sender choose it.')}
                    </UiText>
                  )}
                </View>
              )
            }

            return (
              <Alert status='warning'>
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>{limit}</Alert.Title>
                  <Alert.Description>
                    {t('To receive more, open another channel or use an on-chain address.')}
                  </Alert.Description>
                  <View className='mt-2 flex-row flex-wrap gap-2'>
                    <Link
                      href={{
                        pathname: '/lightning/[chainId]/open-channel',
                        params: {
                          chainId: scope.chainId,
                          assetId: asset.assetId,
                          // A new channel receives about what goes in: what is missing, in whole units.
                          amount: wholeUnits(missing),
                        },
                      }}
                      asChild
                    >
                      <Button size='sm'>{t('Open a channel')}</Button>
                    </Link>
                    <Link
                      href={{
                        pathname: '/receive',
                        params: { assetId: asset.assetId, via: 'address' },
                      }}
                      replace
                      asChild
                    >
                      <Button size='sm' variant='tertiary'>
                        {t('Use an address')}
                      </Button>
                    </Link>
                  </View>
                </Alert.Content>
              </Alert>
            )
          })()}

          <Controller
            control={control}
            name='description'
            render={({ field: description }) => (
              <TextField isDisabled={isPending}>
                <Label>{t('Description')}</Label>
                <Input
                  ref={description.ref}
                  value={description.value}
                  onChangeText={description.onChange}
                  onBlur={description.onBlur}
                  placeholder={t('What is this for?')}
                />
              </TextField>
            )}
          />

          {asset.isNative && (
            <Controller
              control={control}
              name='expirySecs'
              render={({ field: expiry }) => (
                <DetailList>
                  <ExpiryRow
                    value={expiry.value}
                    isDisabled={isPending}
                    onChange={expiry.onChange}
                  />
                </DetailList>
              )}
            />
          )}

          {createInvoice.error && (
            <MutationErrorAlert
              message={errorMessage.ofError(
                createInvoice.error,
                t("Couldn't create the invoice. Try again."),
              )}
            />
          )}
        </AmountEntry>
      )}
    />
  )
}

/** `msat` rounded up to whole base units, as a channel takes it. */
function wholeUnits(msat: bigint): Msat {
  return (((msat + MSAT_PER_BASE_UNIT - 1n) / MSAT_PER_BASE_UNIT) * MSAT_PER_BASE_UNIT).toString()
}
