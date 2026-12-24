import { zodResolver } from '@hookform/resolvers/zod'
import {
  type ChainRecordOf,
  createCustomLiquidChainRecord,
  isBuiltInLiquidChainId,
  LIQUID_CHAIN_BACKENDS,
  LIQUID_NETWORK_KINDS,
  type LiquidChainRecord,
  parseLiquidChainDraft,
  parseLiquidChainRecord,
} from '@repo/wallet-core'
import {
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

import { liquidNetworkKindLabels } from '@/common/chain-families/liquid/network-kind-labels'
import { ExplorerUrlField } from '@/common/chain-families/network-form/ExplorerUrlField'
import { NetworkFormShell } from '@/common/chain-families/network-form/NetworkFormShell'
import { NetworkKindField } from '@/common/chain-families/network-form/NetworkKindField'
import { NetworkNameField } from '@/common/chain-families/network-form/NetworkNameField'
import { useNetworkFormActions } from '@/common/chain-families/network-form/use-network-form-actions'
import { logger } from '@/core/logging'
import UiAccordionSection from '@/ui/UiAccordion/section'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

import { HeadersField } from './components/HeadersField'
import {
  LIQUID_NETWORK_KIND_ORDER,
  type NetworkFormInput,
  type NetworkFormOutput,
  networkFormDefaultsOf,
  networkFormSchemaOf,
} from './network-form-schema'

const log = logger.child({ module: 'network-form' })

const BACKENDS = [LIQUID_CHAIN_BACKENDS.ESPLORA, LIQUID_CHAIN_BACKENDS.WATERFALLS] as const
// Product names, not translated.
const BACKEND_NAMES = {
  [LIQUID_CHAIN_BACKENDS.ESPLORA]: 'Esplora',
  [LIQUID_CHAIN_BACKENDS.WATERFALLS]: 'Waterfalls',
} as const

type Props = {
  /** The network to edit; without one, the form adds a new network. */
  chain?: ChainRecordOf<'liquid'>
  familyName: string
}

/** Adds a Liquid network, or edits a stored one once it reads as a Liquid network. */
export function LiquidNetworkForm({ chain, familyName }: Props) {
  const { t } = useTranslation()

  if (!chain) return <NetworkSettingsForm familyName={familyName} />

  const record = (() => {
    try {
      return parseLiquidChainRecord(chain)
    } catch (error) {
      log.error('A stored network does not match the Liquid chain model', error, {
        chainId: chain.id,
      })

      return null
    }
  })()

  if (!record) {
    return (
      <UiPage isCentered>
        <UiEmptyError title={t("Couldn't read this network's settings.")} />
      </UiPage>
    )
  }

  return <NetworkSettingsForm chain={record} familyName={familyName} />
}

/**
 * A Liquid network's settings. Adding also names the network and picks its kind; editing
 * keeps both, saves the settings and can remove a custom network.
 */
function NetworkSettingsForm({
  chain,
  familyName,
}: {
  chain?: LiquidChainRecord
  familyName: string
}) {
  const { t } = useTranslation()
  // A new network starts from the default settings once; adding reads its id from its backend.
  const [base] = useState(() => chain ?? createCustomLiquidChainRecord(''))
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false)
  const isEditing = chain !== undefined

  const formSchema = useMemo(() => networkFormSchemaOf(t, isEditing), [isEditing, t])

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

  const actions = useNetworkFormActions({
    familyName,
    chain,
    isRemovable: isEditing && !isBuiltInLiquidChainId(chain.id),
    isSubmitting,
    setError,
    backendField: 'backendUrl',
  })

  const onSubmit = handleSubmit(
    async values => {
      // The form's rules cover the core's chain model; its own check stays the final word.
      const draft = (() => {
        try {
          return parseLiquidChainDraft({
            family: base.family,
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
          })
        } catch (error) {
          log.error('The network form built a record the chain model rejects', error)

          return null
        }
      })()

      if (!draft) {
        setError('root', { message: t("These settings can't be saved. Check them and try again.") })

        return
      }

      await actions.save(draft)
    },
    // A collapsed section would hide the fields that hold the problem.
    invalid => {
      if (invalid.timeout || invalid.concurrency) setIsAdvancedOpen(true)
    },
  )

  return (
    <NetworkFormShell actions={actions} rootError={errors.root} onSubmit={() => void onSubmit()}>
      {!isEditing && (
        <>
          <Controller
            control={control}
            name='name'
            render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
              <NetworkNameField
                ref={ref}
                value={value}
                onChange={onChange}
                onBlur={onBlur}
                error={error?.message}
                isDisabled={actions.isBusy}
              />
            )}
          />

          <Controller
            control={control}
            name='network'
            render={({ field: { value, onChange } }) => (
              <NetworkKindField
                kinds={LIQUID_NETWORK_KIND_ORDER}
                labels={liquidNetworkKindLabels(t)}
                value={value}
                isDisabled={actions.isBusy}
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

      <View className='gap-3'>
        <Label>{t('Backend')}</Label>
        <Controller
          control={control}
          name='backend'
          render={({ field: { value, onChange } }) => (
            <Tabs
              value={value}
              onValueChange={next => {
                const backend = BACKENDS.find(candidate => candidate === next)

                if (backend) onChange(backend)
              }}
            >
              <Tabs.List className='self-stretch' accessibilityLabel={t('Backend')}>
                <Tabs.Indicator />
                {BACKENDS.map(backend => (
                  <Tabs.Trigger
                    key={backend}
                    value={backend}
                    className='flex-1'
                    isDisabled={actions.isBusy}
                  >
                    <Tabs.Label>{BACKEND_NAMES[backend]}</Tabs.Label>
                  </Tabs.Trigger>
                ))}
              </Tabs.List>
            </Tabs>
          )}
        />
        <Controller
          control={control}
          name='backendUrl'
          render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
            <TextField isDisabled={actions.isBusy} isInvalid={!!error}>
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

      {isRegtest && (
        <Controller
          control={control}
          name='policyAsset'
          render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
            <TextField isDisabled={actions.isBusy} isInvalid={!!error}>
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

      <HeadersField control={control} isDisabled={actions.isBusy} />

      <UiAccordionSection isCard isOpen={isAdvancedOpen} onOpenChange={setIsAdvancedOpen}>
        <UiAccordionSection.Trigger title={t('Advanced settings')} />
        <UiAccordionSection.Content>
          <Controller
            control={control}
            name='utxoOnly'
            render={({ field: { value, onChange } }) => (
              <ControlField
                isSelected={value}
                onSelectedChange={onChange}
                isDisabled={actions.isBusy}
              >
                <Label className='flex-1'>{t('UTXO only')}</Label>
                <ControlField.Indicator />
              </ControlField>
            )}
          />
          <Controller
            control={control}
            name='timeout'
            render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
              <TextField isDisabled={actions.isBusy} isInvalid={!!error}>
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
              <TextField isDisabled={actions.isBusy} isInvalid={!!error}>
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
        </UiAccordionSection.Content>
      </UiAccordionSection>

      <Controller
        control={control}
        name='explorerUrl'
        render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
          <ExplorerUrlField
            ref={ref}
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            error={error?.message}
            isDisabled={actions.isBusy}
            placeholder='https://blockstream.info/liquid/'
          />
        )}
      />
    </NetworkFormShell>
  )
}
