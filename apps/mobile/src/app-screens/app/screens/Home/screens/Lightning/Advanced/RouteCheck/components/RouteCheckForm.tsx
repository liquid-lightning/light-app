import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ControlField,
  Description,
  FieldError,
  Input,
  Label,
  TagGroup,
  TextArea,
  TextField,
} from 'heroui-native'
import { useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { MutationErrorAlert } from '@/app-screens/app/screens/Home/components/MutationErrorAlert'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { MsatAmountField } from '@/app-screens/app/screens/Home/lightning/components/MsatAmountField'
import {
  DEFAULT_FINAL_CLTV,
  parseWholeNumber,
  splitList,
  U32_MAX,
} from '@/app-screens/app/screens/Home/lightning/form-scalars'
import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import { useReadMsatAmount } from '@/app-screens/app/screens/Home/lightning/hooks/use-read-msat-amount'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

import { RouteCheckResult } from './RouteCheckResult'

// light-app's prefills (`SheetHost.kt:1956-1975`): 25,000 sat, 250 sat fee, CLTV 18, delay 2016.
const DEFAULT_AMOUNT_MSAT = '25000000'
const DEFAULT_MAX_FEE_MSAT = '250000'
const DEFAULT_MAX_DELAY = '2016'
const LAYERS = ['auto.localchans', 'auto.no_mpp_support', 'auto.sourcefree', 'xpay'] as const
const DEFAULT_LAYERS = ['auto.localchans', 'auto.no_mpp_support']

const valuesSchema = z.object({
  fromThisNode: z.boolean(),
  source: z.string(),
  destination: z.string(),
  amount: z.string(),
  finalCltv: z.string(),
  maxFee: z.string(),
  maxDelay: z.string(),
  layers: z.array(z.string()),
  customLayers: z.string(),
})

/** Where from, where to and how much; the check asks the node for routes without paying. */
export function RouteCheckForm({ nativeAsset }: { nativeAsset: LightningDisplayAsset }) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const msat = useMsatFormat()
  const readAmount = useReadMsatAmount()
  const errorMessage = useLightningErrorMessage()
  const node = useQuery(lightningQueries.node(scope))
  const check = useMutation(lightningMutations.routeCheck(scope))

  const formSchema = useMemo(
    () =>
      valuesSchema.transform((values, ctx) => {
        // Routes carry msat; a fee limit may be zero.
        const amount = readAmount(values.amount, nativeAsset, { allowsMsat: true })
        const maxFee = msat.parse(values.maxFee, nativeAsset)
        const finalCltv = parseWholeNumber(values.finalCltv, U32_MAX)
        const maxDelay = values.maxDelay === '' ? null : parseWholeNumber(values.maxDelay, U32_MAX)
        const source = values.source.trim()
        const destination = values.destination.trim()

        if (!values.fromThisNode && source === '') {
          ctx.addIssue({
            code: 'custom',
            path: ['source'],
            message: t('Enter the source node ID.'),
          })
        }
        if (destination === '') {
          ctx.addIssue({
            code: 'custom',
            path: ['destination'],
            message: t('Enter the destination node ID.'),
          })
        }
        if (amount.issue !== null) {
          ctx.addIssue({ code: 'custom', path: ['amount'], message: amount.issue })
        }
        if (maxFee === null) {
          ctx.addIssue({ code: 'custom', path: ['maxFee'], message: t('Enter a valid amount.') })
        }
        if (finalCltv === null) {
          ctx.addIssue({ code: 'custom', path: ['finalCltv'], message: t('Enter a whole number.') })
        }
        if (values.maxDelay !== '' && maxDelay === null) {
          ctx.addIssue({ code: 'custom', path: ['maxDelay'], message: t('Enter a whole number.') })
        }

        if (amount.issue !== null || maxFee === null || finalCltv === null || destination === '') {
          return z.NEVER
        }
        if (!values.fromThisNode && source === '') return z.NEVER
        if (values.maxDelay !== '' && maxDelay === null) return z.NEVER

        return {
          source: values.fromThisNode ? null : source,
          destination,
          amount: amount.msat,
          maxFee,
          finalCltv,
          maxDelay,
          layers: [...values.layers, ...splitList(values.customLayers)],
        }
      }),
    [t, msat, readAmount, nativeAsset],
  )

  const {
    control,
    handleSubmit,
    formState: { isValid, isSubmitting },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: {
      fromThisNode: true,
      source: '',
      destination: '',
      amount: msat.toInputText(DEFAULT_AMOUNT_MSAT, nativeAsset),
      finalCltv: String(DEFAULT_FINAL_CLTV),
      maxFee: msat.toInputText(DEFAULT_MAX_FEE_MSAT, nativeAsset),
      maxDelay: DEFAULT_MAX_DELAY,
      layers: DEFAULT_LAYERS,
      customLayers: '',
    },
  })

  const fromThisNode = useWatch({ control, name: 'fromThisNode' })
  const isPending = isSubmitting || check.isPending

  const onSubmit = handleSubmit(async input => {
    try {
      await check.mutateAsync(input)
    } catch {
      // The mutation's error state carries the failure to the alert.
    }
  })

  const amountField = (name: 'amount' | 'maxFee', label: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
        <MsatAmountField
          ref={ref}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          error={error?.message}
          asset={nativeAsset}
          label={label}
          isDisabled={isPending}
          className='flex-1'
        />
      )}
    />
  )

  const numberField = (name: 'finalCltv' | 'maxDelay', label: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
        <TextField isDisabled={isPending} isInvalid={!!error} className='w-32'>
          <Label>{label}</Label>
          <Input
            ref={ref}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            keyboardType='number-pad'
          />
          <FieldError>{error?.message}</FieldError>
        </TextField>
      )}
    />
  )

  const nodeIdField = (name: 'source' | 'destination', label: string, placeholder: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
        <TextField isDisabled={isPending} isInvalid={!!error}>
          <Label>{label}</Label>
          <TextArea
            ref={ref}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            placeholder={placeholder}
            autoCapitalize='none'
            autoCorrect={false}
            spellCheck={false}
            submitBehavior='blurAndSubmit'
            returnKeyType='done'
          />
          <FieldError>{error?.message}</FieldError>
        </TextField>
      )}
    />
  )

  return (
    <PageFrame
      footer={
        <UiButtonPending
          isPending={isPending}
          isDisabled={!isValid || isPending}
          onPress={() => void onSubmit()}
        >
          {isPending ? t('Querying askrene…') : t('Check route')}
        </UiButtonPending>
      }
    >
      <Controller
        control={control}
        name='fromThisNode'
        render={({ field: { value, onChange } }) => (
          <ControlField isSelected={value} onSelectedChange={onChange} isDisabled={isPending}>
            <View className='flex-1'>
              <Label>{t('From this node')}</Label>
              <Description numberOfLines={1}>{node.data?.id ?? '—'}</Description>
            </View>
            <ControlField.Indicator />
          </ControlField>
        )}
      />
      {!fromThisNode && nodeIdField('source', t('Source'), t('Source node ID'))}
      {nodeIdField('destination', t('Destination'), t('Destination node ID'))}

      <View className='flex-row gap-3'>
        {amountField('amount', t('Amount'))}
        {numberField('finalCltv', t('Final CLTV'))}
      </View>
      <View className='flex-row gap-3'>
        {amountField('maxFee', t('Max fee'))}
        {numberField('maxDelay', t('Max delay'))}
      </View>

      <View className='gap-2'>
        <UiText variant='title-small'>{t('Layers')}</UiText>
        <Controller
          control={control}
          name='layers'
          render={({ field: { value, onChange } }) => (
            <TagGroup
              selectionMode='multiple'
              selectedKeys={value}
              isDisabled={isPending}
              onSelectionChange={keys => onChange(LAYERS.filter(layer => keys.has(layer)))}
            >
              <TagGroup.List>
                {LAYERS.map(layer => (
                  <TagGroup.Item key={layer} id={layer}>
                    <TagGroup.ItemLabel>{layer}</TagGroup.ItemLabel>
                  </TagGroup.Item>
                ))}
              </TagGroup.List>
            </TagGroup>
          )}
        />
        <Controller
          control={control}
          name='customLayers'
          render={({ field: { value, onChange, onBlur, ref } }) => (
            <TextField isDisabled={isPending}>
              <Input
                ref={ref}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder={t('Custom layer names, comma separated')}
                autoCapitalize='none'
                autoCorrect={false}
                spellCheck={false}
              />
            </TextField>
          )}
        />
      </View>

      {check.error && (
        <MutationErrorAlert
          message={errorMessage.ofError(
            check.error,
            t("Couldn't find a route. Check the details and try again."),
          )}
        />
      )}

      {check.data && check.variables && (
        <RouteCheckResult
          result={check.data}
          requested={check.variables.amount}
          nativeAsset={nativeAsset}
        />
      )}
    </PageFrame>
  )
}
