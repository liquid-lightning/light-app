import { zodResolver } from '@hookform/resolvers/zod'
import {
  createCustomLiquidChainRecord,
  isBuiltInLiquidChainId,
  isChainSettingsError,
  LIQUID_CHAIN_BACKENDS,
  LIQUID_NETWORK_KINDS,
  type LiquidChainRecord,
  parseLiquidChainDraft,
  parseLiquidChainRecord,
} from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  Accordion,
  Alert,
  Button,
  ControlField,
  Description,
  FieldError,
  Input,
  InputGroup,
  Label,
  Tabs,
  TextField,
} from 'heroui-native'
import { useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'

import { walletMutations } from '@/api/modules/wallet'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { useAppPaddings } from '@/theme/utils'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

import { HeadersField } from './components/HeadersField'
import { NetworkKindField } from './components/NetworkKindField'
import {
  addNetworkFormSchemaOf,
  MAX_NETWORK_NAME_LENGTH,
  type NetworkFormInput,
  type NetworkFormOutput,
  networkFormDefaultsOf,
  networkFormSchemaOf,
} from './network-form-schema'

const log = logger.child({ module: 'network-form' })

const ADVANCED_SECTION = 'advanced'

type Props = {
  /** The network to edit; without one, the form adds a new network. */
  chain?: LiquidChainRecord
}

/**
 * A Liquid network's settings. Adding also names the network and picks its kind; editing
 * keeps both, saves the settings and can remove a custom network.
 */
export function NetworkForm({ chain }: Props) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const addChain = useMutation(walletMutations.addChain())
  const updateChain = useMutation(walletMutations.updateChain())
  const removeChain = useMutation(walletMutations.removeChain())
  // A new network starts from the default settings once; adding reads its id from its backend.
  const [base] = useState(() => chain ?? createCustomLiquidChainRecord(''))
  const [openSection, setOpenSection] = useState<string | undefined>()
  // The network the wallet already has when adding found the backend serves one of its own.
  const [existingChainId, setExistingChainId] = useState<string | undefined>()

  const isEditing = chain !== undefined
  const isRemovable = isEditing && !isBuiltInLiquidChainId(chain.id)

  const formSchema = useMemo(
    () => (isEditing ? networkFormSchemaOf(t) : addNetworkFormSchemaOf(t)),
    [isEditing, t],
  )

  const {
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { isSubmitting, errors },
  } = useForm<NetworkFormInput, unknown, NetworkFormOutput>({
    resolver: zodResolver(formSchema),
    mode: 'onTouched',
    defaultValues: networkFormDefaultsOf(base),
  })
  const network = useWatch({ control, name: 'network' })
  const isRegtest = network === LIQUID_NETWORK_KINDS.REGTEST

  const isSaving = isSubmitting || addChain.isPending || updateChain.isPending
  const isBusy = isSaving || removeChain.isPending

  let submitLabel = isSaving ? t('Adding…') : t('Add network')
  if (isEditing) submitLabel = isSaving ? t('Saving…') : t('Save')
  const removeLabel = removeChain.isPending ? t('Removing…') : t('Remove network')

  const onSubmit = handleSubmit(
    async values => {
      setExistingChainId(undefined)

      // The form's rules cover the core's chain model; its own check stays the final word.
      const record = (() => {
        try {
          const draft = {
            chainGroupId: base.chainGroupId,
            name: values.name,
            settings: {
              network: values.network,
              ...(isRegtest && values.policyAsset ? { policyAsset: values.policyAsset } : {}),
              backend: {
                url: values.backendUrl,
                ...(values.backend === LIQUID_CHAIN_BACKENDS.WATERFALLS
                  ? { waterfalls: true }
                  : {}),
                ...(values.utxoOnly ? { utxoOnly: true } : {}),
                ...(values.headers.length > 0 ? { headers: values.headers } : {}),
                ...(values.timeout === undefined ? {} : { timeout: values.timeout }),
                ...(values.concurrency === undefined ? {} : { concurrency: values.concurrency }),
              },
              ...(values.explorerUrl ? { explorerUrl: values.explorerUrl } : {}),
            },
          }

          return chain === undefined
            ? { draft: parseLiquidChainDraft(draft) }
            : { chain: parseLiquidChainRecord({ ...draft, id: chain.id }) }
        } catch (error) {
          log.error('The network form built a record the chain model rejects', error)

          return null
        }
      })()

      if (!record) {
        setError('root', { message: t("These settings can't be saved. Check them and try again.") })

        return
      }

      // The core reads which network the backend serves before it stores anything; what it finds
      // is a `ChainSettingsError` shown where it belongs. Other refusals cannot follow from this
      // form, so the user gets a general message and the mutation cache records them.
      try {
        if (record.chain) {
          await updateChain.mutateAsync({ chain: record.chain })
          void emitter.emit('success', {
            message: t('{{name}} saved', { name: record.chain.name }),
          })
        } else if (record.draft) {
          await addChain.mutateAsync({ chain: record.draft })
        }
      } catch (error) {
        if (isChainSettingsError(error, 'chain-exists')) {
          setExistingChainId(error.chainId)
          setError('root', { message: t('This network already exists. Edit it instead.') })

          return
        }
        if (isChainSettingsError(error, 'chain-mismatch')) {
          setError('backendUrl', { message: t('This backend serves a different network.') })

          return
        }
        if (isChainSettingsError(error, 'backend-unreachable')) {
          setError('backendUrl', { message: t("Couldn't reach this backend.") })

          return
        }

        void emitter.emit('error', {
          message: isEditing
            ? t("Couldn't save the network. Try again.")
            : t("Couldn't add the network. Try again."),
        })

        return
      }

      router.dismissTo('/settings/networks')
    },
    // A collapsed section would hide the fields that hold the problem.
    invalid => {
      if (invalid.timeout || invalid.concurrency) setOpenSection(ADVANCED_SECTION)
    },
  )

  // The extension removes a custom network without asking; so does this page.
  const remove = async () => {
    // Only a custom network being edited offers removal.
    if (!isRemovable) return

    try {
      await removeChain.mutateAsync({ chainId: chain.id })
    } catch {
      void emitter.emit('error', { message: t("Couldn't remove the network. Try again.") })

      return
    }

    router.dismissTo('/settings/networks')
  }

  return (
    <View className='bg-background flex-1'>
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps='handled'
        // The system insets the content by the header, the safe area and the tab
        // bar, outside the content: content stretched to the screen's height
        // would overflow it by those insets, so the actions follow the content.
        contentInsetAdjustmentBehavior='automatic'
        style={{ flex: 1 }}
        contentContainerStyle={{
          gap: 24,
          paddingTop: 16,
          paddingBottom: 16,
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
        }}
      >
        {!isEditing && (
          <>
            <UiText variant='body-medium' className='text-muted'>
              {t('Protocol: {{name}}', { name: 'Liquid' })}
            </UiText>

            <Controller
              control={control}
              name='name'
              render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
                <TextField isDisabled={isBusy} isInvalid={!!error}>
                  <Label>{t('Network name')}</Label>
                  <Input
                    ref={ref}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    maxLength={MAX_NETWORK_NAME_LENGTH}
                    returnKeyType='next'
                  />
                  <FieldError>{error?.message}</FieldError>
                </TextField>
              )}
            />

            <Controller
              control={control}
              name='network'
              render={({ field: { value, onChange } }) => (
                <NetworkKindField
                  value={value}
                  isDisabled={isBusy}
                  onChange={next => {
                    onChange(next)
                    // Only a regtest network has a policy asset of its own.
                    if (next !== LIQUID_NETWORK_KINDS.REGTEST) {
                      setValue('policyAsset', '', { shouldValidate: true })
                    }
                  }}
                />
              )}
            />
          </>
        )}

        {isRegtest && (
          <Controller
            control={control}
            name='policyAsset'
            render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
              <TextField isDisabled={isBusy} isInvalid={!!error}>
                <Label>{t('Policy asset (L-BTC)')}</Label>
                <Input
                  ref={ref}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  autoCapitalize='none'
                  autoCorrect={false}
                  spellCheck={false}
                />
                <Description>
                  {t(
                    'The L-BTC asset ID on this network. Leave empty to use the default regtest asset.',
                  )}
                </Description>
                <FieldError>{error?.message}</FieldError>
              </TextField>
            )}
          />
        )}

        <View className='gap-3'>
          <Label>{t('Backend')}</Label>
          <Controller
            control={control}
            name='backend'
            render={({ field: { value, onChange } }) => (
              <Tabs
                value={value}
                onValueChange={next => {
                  if (
                    next === LIQUID_CHAIN_BACKENDS.ESPLORA ||
                    next === LIQUID_CHAIN_BACKENDS.WATERFALLS
                  ) {
                    onChange(next)
                  }
                }}
              >
                <Tabs.List>
                  <Tabs.Indicator />
                  <Tabs.Trigger value={LIQUID_CHAIN_BACKENDS.ESPLORA} isDisabled={isBusy}>
                    <Tabs.Label>Esplora</Tabs.Label>
                  </Tabs.Trigger>
                  <Tabs.Trigger value={LIQUID_CHAIN_BACKENDS.WATERFALLS} isDisabled={isBusy}>
                    <Tabs.Label>Waterfalls</Tabs.Label>
                  </Tabs.Trigger>
                </Tabs.List>
              </Tabs>
            )}
          />
          <Controller
            control={control}
            name='backendUrl'
            render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
              <TextField isDisabled={isBusy} isInvalid={!!error}>
                <Input
                  ref={ref}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  accessibilityLabel={t('Backend URL')}
                  placeholder='https://blockstream.info/liquid/api'
                  autoCapitalize='none'
                  autoCorrect={false}
                  spellCheck={false}
                  keyboardType='url'
                />
                {/* The one note the extension has no need for: loopback on a phone. */}
                {isRegtest && (
                  <Description>
                    {t(
                      "On a phone, 127.0.0.1 is the phone itself. To reach a node on your computer, use the computer's LAN address.",
                    )}
                  </Description>
                )}
                <FieldError>{error?.message}</FieldError>
              </TextField>
            )}
          />
        </View>

        <HeadersField control={control} isDisabled={isBusy} />

        <Accordion selectionMode='single' value={openSection} onValueChange={setOpenSection}>
          <Accordion.Item value={ADVANCED_SECTION}>
            <Accordion.Trigger>
              <UiText variant='title-small' className='flex-1'>
                {t('Advanced settings')}
              </UiText>
              <Accordion.Indicator />
            </Accordion.Trigger>
            <Accordion.Content className='gap-4'>
              <Controller
                control={control}
                name='utxoOnly'
                render={({ field: { value, onChange } }) => (
                  <ControlField isSelected={value} onSelectedChange={onChange} isDisabled={isBusy}>
                    <Label className='flex-1'>{t('UTXO only')}</Label>
                    <ControlField.Indicator />
                  </ControlField>
                )}
              />
              <Controller
                control={control}
                name='timeout'
                render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
                  <TextField isDisabled={isBusy} isInvalid={!!error}>
                    <Label>{t('Timeout')}</Label>
                    <InputGroup>
                      <InputGroup.Input
                        ref={ref}
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        keyboardType='number-pad'
                      />
                      <InputGroup.Suffix isDecorative>
                        <UiText variant='body-medium' className='text-muted'>
                          {t('sec')}
                        </UiText>
                      </InputGroup.Suffix>
                    </InputGroup>
                    <FieldError>{error?.message}</FieldError>
                  </TextField>
                )}
              />
              <Controller
                control={control}
                name='concurrency'
                render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
                  <TextField isDisabled={isBusy} isInvalid={!!error}>
                    <Label>{t('Concurrency')}</Label>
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
            </Accordion.Content>
          </Accordion.Item>
        </Accordion>

        <Controller
          control={control}
          name='explorerUrl'
          render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
            <TextField isDisabled={isBusy} isInvalid={!!error}>
              <Label>{t('Explorer URL')}</Label>
              <Input
                ref={ref}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder='https://blockstream.info/liquid/'
                autoCapitalize='none'
                autoCorrect={false}
                spellCheck={false}
                keyboardType='url'
              />
              <Description>{t('Where the “View on explorer” links lead.')}</Description>
              <FieldError>{error?.message}</FieldError>
            </TextField>
          )}
        />

        {errors.root?.message !== undefined && (
          <Alert status='danger'>
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>{errors.root.message}</Alert.Title>
              {existingChainId !== undefined && (
                <Button
                  size='sm'
                  variant='secondary'
                  className='mt-2 self-start'
                  onPress={() =>
                    router.replace({
                      pathname: '/settings/networks/[chainId]',
                      params: { chainId: existingChainId },
                    })
                  }
                >
                  {t('Edit network')}
                </Button>
              )}
            </Alert.Content>
          </Alert>
        )}

        <View className='gap-3'>
          {isRemovable && (
            <UiButtonPending
              variant='danger'
              isPending={removeChain.isPending}
              isDisabled={isBusy}
              onPress={() => void remove()}
            >
              {removeLabel}
            </UiButtonPending>
          )}
          <UiButtonPending isPending={isSaving} isDisabled={isBusy} onPress={() => void onSubmit()}>
            {submitLabel}
          </UiButtonPending>
        </View>
      </KeyboardAwareScrollView>
    </View>
  )
}
