import { zodResolver } from '@hookform/resolvers/zod'
import type { InvoiceOptions } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Alert, Input, Label, TextField } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { AmountEntry } from '@/app-screens/app/components/AmountEntry'
import { DEFAULT_EXPIRY_SECS, ExpiryRow } from '@/app-screens/app/components/ExpiryRow'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useReadMsatAmount } from '@/app-screens/app/hooks/use-read-msat-amount'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { shortId } from '@/helpers/formatters'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { ParameterForm } from '../../components/ParameterForm'
import { type Parameter, ParameterList } from '../../components/ParameterList'
import { WarningNote } from '../../components/WarningNote'
import { DEFAULT_FINAL_CLTV, parseWholeNumber, U32_MAX } from '../../form-scalars'
import { PrivateChannelsForm } from './PrivateChannelsForm'

const PREIMAGE = /^[0-9a-f]{64}$/iu
// How much of each end of an address or a preimage its row shows.
const SHORT_KEEP = 6

type NodeOptions = Omit<InvoiceOptions, 'expirySecs'>

/** The amount, what it is for, how long it can be paid, and what else the node is told. */
export function InvoiceParametersForm({ native }: { native: LightningDisplayAsset }) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const { format, parse } = useMsatFormat()
  const readAmount = useReadMsatAmount()
  const errorMessage = useLightningErrorMessage()
  const createInvoice = useMutation(lightningMutations.createInvoice(scope))
  const balances = useQuery(lightningQueries.balances(scope))
  const [options, setOptions] = useState<NodeOptions>({})

  const formSchema = useMemo(
    () =>
      z
        .object({ amount: z.string(), description: z.string(), expirySecs: z.number() })
        .superRefine(({ amount }, ctx) => {
          // Left empty, the payer chooses it.
          if (amount === '') return

          const { issue } = readAmount(amount, native, { allowsMsat: true })

          if (issue !== null) ctx.addIssue({ code: 'custom', path: ['amount'], message: issue })
        }),
    [readAmount, native],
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
  const amountText = useWatch({ control, name: 'amount' })
  const asked = parse(amountText, native)
  const canReceive = balances.data?.assets.find(
    ({ assetId }) => assetId === native.assetId,
  )?.canReceive
  const isPending = isSubmitting || createInvoice.isPending

  const onSubmit = handleSubmit(async values => {
    try {
      const { paymentHash } = await createInvoice.mutateAsync({
        assetId: native.assetId,
        amount: values.amount === '' ? null : parse(values.amount, native),
        description: values.description,
        options: { ...options, expirySecs: values.expirySecs },
      })

      router.replace({
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/invoice/[paymentHash]',
        params: { accountGroupId: scope.accountGroupId, chainId: scope.chainId, paymentHash },
      })
    } catch {
      // The mutation's error state shows the failure.
    }
  })

  const setOption = (option: NodeOptions) => setOptions(current => ({ ...current, ...option }))

  const preimageWarning = (
    <WarningNote
      title={t('Keep the preimage secret')}
      description={t(
        'Whoever knows it can take the payment on its way to you. Use a random one, and only once.',
      )}
    />
  )
  const { exposePrivateChannels: exposed } = options

  const parameters: Parameter[] = [
    {
      key: 'label',
      label: t('Label'),
      description: t("The invoice's name on your node. The payer doesn't see it."),
      value: options.label ?? null,
      renderForm: closeWith => (
        <ParameterForm
          label={t('Label')}
          initial={options.label ?? null}
          issueOf={text => (text === '' ? t('Enter a label.') : null)}
          onSave={label => closeWith(() => setOption({ label }))}
          onRemove={() => closeWith(() => setOption({ label: undefined }))}
        />
      ),
    },
    {
      key: 'cltv',
      label: t('CLTV'),
      description: t('How many blocks your node has to claim the payment.'),
      value: options.cltv === undefined ? null : t('{{blocks}} blocks', { blocks: options.cltv }),
      renderForm: closeWith => (
        <ParameterForm
          label={t('CLTV')}
          initial={options.cltv?.toString() ?? null}
          issueOf={text =>
            parseWholeNumber(text, U32_MAX) === null ? t('Enter a whole number.') : null
          }
          isNumber
          placeholder={String(DEFAULT_FINAL_CLTV)}
          hint={t('In blocks')}
          onSave={text => closeWith(() => setOption({ cltv: Number(text) }))}
          onRemove={() => closeWith(() => setOption({ cltv: undefined }))}
        />
      ),
    },
    {
      key: 'fallback',
      label: t('Fallback address'),
      description: t("An on-chain address for a payer who can't pay over Lightning."),
      value: options.fallback === undefined ? null : shortId(options.fallback, SHORT_KEEP),
      renderForm: closeWith => (
        <ParameterForm
          label={t('Fallback address')}
          initial={options.fallback ?? null}
          issueOf={text => (text === '' ? t('Enter an address.') : null)}
          onSave={fallback => closeWith(() => setOption({ fallback }))}
          onRemove={() => closeWith(() => setOption({ fallback: undefined }))}
        />
      ),
    },
    {
      key: 'preimage',
      label: t('Preimage'),
      description: t('The secret that proves the payment. Your node makes a random one itself.'),
      value: options.preimage === undefined ? null : shortId(options.preimage, SHORT_KEEP),
      warning: preimageWarning,
      renderForm: closeWith => (
        <ParameterForm
          label={t('Preimage')}
          initial={options.preimage ?? null}
          issueOf={text => (PREIMAGE.test(text) ? null : t('Enter 64 hex characters.'))}
          placeholder={t('64 hex characters')}
          note={preimageWarning}
          onSave={text => closeWith(() => setOption({ preimage: text.toLowerCase() }))}
          onRemove={() => closeWith(() => setOption({ preimage: undefined }))}
        />
      ),
    },
    {
      key: 'exposePrivateChannels',
      label: t('Private channels'),
      description: t('Which of them the invoice names, so that the payment can find you.'),
      value: (() => {
        if (exposed === undefined) return null
        if (Array.isArray(exposed)) return exposed.join(', ')

        return exposed ? t('All') : t('None')
      })(),
      renderForm: closeWith => (
        <PrivateChannelsForm
          value={exposed ?? null}
          onSave={exposePrivateChannels => closeWith(() => setOption({ exposePrivateChannels }))}
          onRemove={() => closeWith(() => setOption({ exposePrivateChannels: undefined }))}
        />
      ),
    },
  ]

  return (
    <Controller
      control={control}
      name='amount'
      render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
        <AmountEntry
          notice={
            createInvoice.error && (
              <MutationErrorAlert
                message={errorMessage.ofError(
                  createInvoice.error,
                  t("Couldn't create the invoice. Try again."),
                )}
              />
            )
          }
          asset={native}
          allowsMsat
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
            const limit =
              canReceive === undefined
                ? null
                : t('You can receive up to {{amount}} over Lightning.', {
                    amount: format(canReceive, native),
                  })

            if (canReceive !== undefined && asked !== null && BigInt(asked) > BigInt(canReceive)) {
              return (
                <Alert status='warning'>
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Title>{limit}</Alert.Title>
                    <Alert.Description>
                      {t('To receive more, open another channel or use an on-chain address.')}
                    </Alert.Description>
                  </Alert.Content>
                </Alert>
              )
            }

            return (
              <View className='gap-0.5'>
                {limit !== null && (
                  <UiText variant='body-small' className='text-muted'>
                    {limit}
                  </UiText>
                )}
                {value === '' && (
                  <UiText variant='body-small' className='text-muted'>
                    {t('Leave the amount empty to let the sender choose it.')}
                  </UiText>
                )}
              </View>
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

          <ParameterList parameters={parameters} isDisabled={isPending}>
            <Controller
              control={control}
              name='expirySecs'
              render={({ field: expiry }) => (
                <ExpiryRow value={expiry.value} isDisabled={isPending} onChange={expiry.onChange} />
              )}
            />
          </ParameterList>
        </AmountEntry>
      )}
    />
  )
}
