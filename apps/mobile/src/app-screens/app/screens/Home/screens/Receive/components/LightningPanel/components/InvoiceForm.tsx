import { zodResolver } from '@hookform/resolvers/zod'
import type { InvoiceOptions, LightningInvoice, LightningScope } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import {
  Alert,
  Button,
  ControlField,
  Description,
  FieldError,
  Input,
  Label,
  Radio,
  RadioGroup,
  TextField,
} from 'heroui-native'
import { useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { AssetPicker } from '@/app-screens/app/screens/Home/components/AssetPicker'
import { MsatAmountField } from '@/app-screens/app/screens/Home/components/MsatAmountField'
import { MutationErrorAlert } from '@/app-screens/app/screens/Home/components/MutationErrorAlert'
import {
  DEFAULT_FINAL_CLTV,
  parseWholeNumber,
  splitList,
  U32_MAX,
} from '@/app-screens/app/screens/Home/form-scalars'
import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { useReadMsatAmount } from '@/app-screens/app/screens/Home/hooks/use-read-msat-amount'
import UiAccordionSection from '@/ui/UiAccordion/section'
import UiButtonPending from '@/ui/UiButton/pending'

type Props = {
  scope: LightningScope
  /** Native first, never empty. */
  assets: readonly [LightningDisplayAsset, ...LightningDisplayAsset[]]
  /** Selected first when it is one of `assets`; the native asset otherwise. */
  initialAssetId: string | undefined
  onCreated: (invoice: LightningInvoice, asset: LightningDisplayAsset) => void
}

// light-app prefills 7 days (`SheetHost.kt:615`).
const DEFAULT_EXPIRY_DAYS = '7'
const SECONDS_PER = { days: 86_400, hours: 3_600, minutes: 60 }
const PREIMAGE = /^[0-9a-f]{64}$/iu
// light-app's choices for `exposeprivatechannels` (`SheetHost.kt:742`).
const EXPOSE_MODES = ['default', 'true', 'false', 'scids'] as const

/** light-app's "Create invoice": the asset, amount or any, description, expiry, and Advanced. */
export function InvoiceForm({ scope, assets, initialAssetId, onCreated }: Props) {
  const { t } = useTranslation()
  const { format, parse, unitLabel } = useMsatFormat()
  const readAmount = useReadMsatAmount()
  const errorMessage = useLightningErrorMessage()
  const createInvoice = useMutation(lightningMutations.createInvoice(scope))
  const balances = useQuery(lightningQueries.balances(scope))
  const [native] = assets

  const formSchema = useMemo(() => {
    const assetOf = (assetId: string) => assets.find(asset => asset.assetId === assetId) ?? native

    return z
      .object({
        assetId: z.string(),
        anyAmount: z.boolean(),
        amount: z.string(),
        description: z.string(),
        expiryDays: z.string(),
        expiryHours: z.string(),
        expiryMinutes: z.string(),
        label: z.string(),
        cltv: z.string(),
        fallback: z.string(),
        preimageAuto: z.boolean(),
        preimage: z.string(),
        expose: z.enum(EXPOSE_MODES),
        scids: z.string(),
      })
      .superRefine((values, ctx) => {
        const asset = assetOf(values.assetId)
        const issue = (path: string, message: string) =>
          ctx.addIssue({ code: 'custom', path: [path], message })

        // light-app: "Any amount" is for a native invoice only; an asset invoice needs one.
        if (!(asset.isNative && values.anyAmount)) {
          // An invoice asks for msat.
          const amount = readAmount(values.amount, asset, { allowsMsat: true })

          if (amount.issue !== null) issue('amount', amount.issue)
        }

        // Expiry and the Advanced options are CLN's, for a native invoice.
        if (!asset.isNative) return

        for (const field of ['expiryDays', 'expiryHours', 'expiryMinutes'] as const) {
          if (values[field] !== '' && parseWholeNumber(values[field]) === null) {
            issue(field, t('Enter a whole number.'))
          }
        }

        if (values.cltv !== '' && parseWholeNumber(values.cltv, U32_MAX) === null) {
          issue('cltv', t('Enter a whole number.'))
        }

        if (!values.preimageAuto && !PREIMAGE.test(values.preimage)) {
          issue('preimage', t('Enter 64 hex characters.'))
        }

        if (values.expose === 'scids' && splitList(values.scids).length === 0) {
          issue('scids', t('Enter at least one short channel ID.'))
        }
      })
  }, [t, readAmount, assets, native])

  const {
    control,
    handleSubmit,
    setValue,
    formState: { isValid, isSubmitting },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: {
      assetId:
        assets.find(candidate => candidate.assetId === initialAssetId)?.assetId ?? native.assetId,
      anyAmount: false,
      amount: '',
      description: '',
      expiryDays: DEFAULT_EXPIRY_DAYS,
      expiryHours: '0',
      expiryMinutes: '0',
      label: '',
      cltv: '',
      fallback: '',
      preimageAuto: true,
      preimage: '',
      expose: 'default' as const,
      scids: '',
    },
  })

  const [assetId, anyAmount, amountInput, preimageAuto, expose] = useWatch({
    control,
    name: ['assetId', 'anyAmount', 'amount', 'preimageAuto', 'expose'],
  })
  const asset = assets.find(candidate => candidate.assetId === assetId) ?? native
  const isPending = isSubmitting || createInvoice.isPending

  // light-app warns above what the channels can take in, and offers the asset's
  // channel when there is none to receive on (`MainTab.kt:396-401`).
  const canReceive = balances.data?.assets.find(row => row.assetId === asset.assetId)?.canReceive
  const askedMsat = asset.isNative && anyAmount ? null : parse(amountInput, asset)
  const receiveWarning = (() => {
    if (canReceive === undefined && !balances.isSuccess) return null
    if (canReceive === undefined || BigInt(canReceive) === 0n) return 'no-channel' as const
    if (askedMsat !== null && BigInt(askedMsat) > BigInt(canReceive)) return 'above' as const

    return null
  })()

  const onSubmit = handleSubmit(async values => {
    const amount = asset.isNative && values.anyAmount ? null : parse(values.amount, asset)
    // A cleared or zero expiry is not sent: the node's default applies (plan §2.2).
    const expirySecs =
      Number(values.expiryDays || 0) * SECONDS_PER.days +
      Number(values.expiryHours || 0) * SECONDS_PER.hours +
      Number(values.expiryMinutes || 0) * SECONDS_PER.minutes
    const exposePrivateChannels = {
      default: undefined,
      true: true,
      false: false,
      scids: splitList(values.scids),
    }[values.expose]
    const options: InvoiceOptions = {
      ...(expirySecs > 0 && { expirySecs }),
      ...(values.label.trim() !== '' && { label: values.label.trim() }),
      ...(values.cltv !== '' && { cltv: Number(values.cltv) }),
      ...(values.fallback.trim() !== '' && { fallback: values.fallback.trim() }),
      ...(!values.preimageAuto && { preimage: values.preimage.toLowerCase() }),
      ...(exposePrivateChannels !== undefined && { exposePrivateChannels }),
    }

    try {
      const invoice = await createInvoice.mutateAsync({
        assetId: asset.assetId,
        amount,
        description: values.description,
        ...(asset.isNative && Object.keys(options).length > 0 && { options }),
      })

      onCreated(invoice, asset)
    } catch {
      // The mutation's error state shows the failure.
    }
  })

  return (
    <View className='gap-6'>
      {assets.length > 1 && (
        <Controller
          control={control}
          name='assetId'
          render={({ field: { value, onChange } }) => (
            <AssetPicker
              assets={assets}
              idOf={asset => asset.assetId}
              value={value}
              label={t('Receive as')}
              isDisabled={isPending}
              onChange={next => {
                onChange(next)
                // light-app clears the amount: it reads in the new asset's unit.
                setValue('amount', '', { shouldValidate: true })
                setValue('anyAmount', false, { shouldValidate: true })
              }}
            />
          )}
        />
      )}

      <View className='gap-2'>
        {asset.isNative && (
          <Controller
            control={control}
            name='anyAmount'
            render={({ field: { value, onChange } }) => (
              <ControlField isSelected={value} onSelectedChange={onChange} isDisabled={isPending}>
                <Label className='flex-1'>{t('Any amount')}</Label>
                <ControlField.Indicator />
              </ControlField>
            )}
          />
        )}
        {!(asset.isNative && anyAmount) && (
          <Controller
            control={control}
            name='amount'
            render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
              <MsatAmountField
                ref={ref}
                value={value}
                onChange={onChange}
                onBlur={onBlur}
                error={error?.message}
                asset={asset}
                label={t('Amount ({{unit}})', { unit: unitLabel(asset) })}
                isDisabled={isPending}
              />
            )}
          />
        )}
      </View>

      <Controller
        control={control}
        name='description'
        render={({ field: { value, onChange, onBlur, ref } }) => (
          <TextField isDisabled={isPending}>
            <Label>{t('Description')}</Label>
            <Input
              ref={ref}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              placeholder={t('What is this for?')}
            />
          </TextField>
        )}
      />

      {asset.isNative && (
        <View className='gap-2'>
          <Label>{t('Expiry')}</Label>
          <View className='flex-row gap-3'>
            {(
              [
                ['expiryDays', t('Days')],
                ['expiryHours', t('Hours')],
                ['expiryMinutes', t('Minutes')],
              ] as const
            ).map(([name, label]) => (
              <Controller
                key={name}
                control={control}
                name={name}
                render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
                  <TextField className='flex-1' isDisabled={isPending} isInvalid={!!error}>
                    <Label>{label}</Label>
                    <Input
                      ref={ref}
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      placeholder='0'
                      keyboardType='number-pad'
                    />
                    <FieldError>{error?.message}</FieldError>
                  </TextField>
                )}
              />
            ))}
          </View>
        </View>
      )}

      {asset.isNative && (
        <UiAccordionSection>
          <UiAccordionSection.Trigger title={t('Advanced options')} />
          <UiAccordionSection.Content>
            <Controller
              control={control}
              name='label'
              render={({ field: { value, onChange, onBlur, ref } }) => (
                <TextField isDisabled={isPending}>
                  <Label>{t('Label')}</Label>
                  <Input
                    ref={ref}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    placeholder={t('Automatic')}
                    autoCapitalize='none'
                    autoCorrect={false}
                  />
                </TextField>
              )}
            />
            <Controller
              control={control}
              name='cltv'
              render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
                <TextField isDisabled={isPending} isInvalid={!!error}>
                  <Label>{t('CLTV')}</Label>
                  <Input
                    ref={ref}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    placeholder={String(DEFAULT_FINAL_CLTV)}
                    keyboardType='number-pad'
                  />
                  <FieldError>{error?.message}</FieldError>
                </TextField>
              )}
            />
            <Controller
              control={control}
              name='fallback'
              render={({ field: { value, onChange, onBlur, ref } }) => (
                <TextField isDisabled={isPending}>
                  <Label>{t('Fallback address (optional)')}</Label>
                  <Input
                    ref={ref}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    autoCapitalize='none'
                    autoCorrect={false}
                  />
                </TextField>
              )}
            />
            <Controller
              control={control}
              name='preimageAuto'
              render={({ field: { value, onChange } }) => (
                <ControlField isSelected={value} onSelectedChange={onChange} isDisabled={isPending}>
                  <View className='flex-1'>
                    <Label>{t('Auto-generate preimage')}</Label>
                    <Description>{t('Random 32-byte preimage generated by the node')}</Description>
                  </View>
                  <ControlField.Indicator />
                </ControlField>
              )}
            />
            {!preimageAuto && (
              <Controller
                control={control}
                name='preimage'
                render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
                  <TextField isDisabled={isPending} isInvalid={!!error}>
                    <Label>{t('Preimage')}</Label>
                    <Input
                      ref={ref}
                      value={value}
                      onChangeText={text => onChange(text.trim())}
                      onBlur={onBlur}
                      placeholder={t('64 hex characters')}
                      autoCapitalize='none'
                      autoCorrect={false}
                    />
                    <FieldError>{error?.message}</FieldError>
                  </TextField>
                )}
              />
            )}
            <Controller
              control={control}
              name='expose'
              render={({ field: { value, onChange } }) => (
                <View className='gap-2'>
                  <Label>{t('Expose private channels')}</Label>
                  <RadioGroup
                    accessibilityLabel={t('Expose private channels')}
                    value={value}
                    isDisabled={isPending}
                    onValueChange={next => {
                      const mode = EXPOSE_MODES.find(candidate => candidate === next)

                      if (mode) onChange(mode)
                    }}
                  >
                    {(
                      [
                        ['default', t('Default')],
                        ['true', t('All')],
                        ['false', t('None')],
                        ['scids', t('Short channel IDs')],
                      ] as const
                    ).map(([mode, label]) => (
                      <RadioGroup.Item key={mode} value={mode}>
                        <Label>{label}</Label>
                        <Radio />
                      </RadioGroup.Item>
                    ))}
                  </RadioGroup>
                  <Description>
                    {t(
                      'All, none, or a list of short channel IDs: picking one rules out the others.',
                    )}
                  </Description>
                </View>
              )}
            />
            {expose === 'scids' && (
              <Controller
                control={control}
                name='scids'
                render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
                  <TextField isDisabled={isPending} isInvalid={!!error}>
                    <Label>{t('Short channel IDs')}</Label>
                    <Input
                      ref={ref}
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      placeholder='848291x1204x1, 851002x88x0'
                      autoCapitalize='none'
                      autoCorrect={false}
                    />
                    <FieldError>{error?.message}</FieldError>
                  </TextField>
                )}
              />
            )}
          </UiAccordionSection.Content>
        </UiAccordionSection>
      )}

      {receiveWarning === 'no-channel' && (
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>
              {t("You can't receive {{symbol}} over Lightning yet.", { symbol: asset.symbol })}
            </Alert.Title>
            <Alert.Description>
              {t('Receiving needs a {{symbol}} channel.', { symbol: asset.symbol })}
            </Alert.Description>
          </Alert.Content>
          <Link
            href={{
              pathname: '/lightning/[chainId]/open-channel',
              params: { chainId: scope.chainId, assetId: asset.assetId },
            }}
            asChild
          >
            <Button variant='secondary' size='sm'>
              {t('Open {{symbol}} channel', { symbol: asset.symbol })}
            </Button>
          </Link>
        </Alert>
      )}

      {receiveWarning === 'above' && canReceive !== undefined && (
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>
              {t('This is more than you can receive over Lightning now: {{amount}}.', {
                amount: format(canReceive, asset),
              })}
            </Alert.Title>
          </Alert.Content>
        </Alert>
      )}

      {createInvoice.error && (
        <MutationErrorAlert
          message={errorMessage.ofError(
            createInvoice.error,
            t("Couldn't create the invoice. Try again."),
          )}
        />
      )}

      <UiButtonPending
        isPending={isPending}
        pendingLabel={t('Creating…')}
        isDisabled={!isValid}
        onPress={() => void onSubmit()}
      >
        {t('Create invoice')}
      </UiButtonPending>
    </View>
  )
}
