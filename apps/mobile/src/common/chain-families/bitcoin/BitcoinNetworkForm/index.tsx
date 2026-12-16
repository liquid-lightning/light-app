import { zodResolver } from '@hookform/resolvers/zod'
import {
  BITCOIN_NETWORK_KINDS,
  type ChainDraftOf,
  type ChainRecordOf,
  createCustomBitcoinChainRecord,
  isBuiltInBitcoinChainId,
} from '@repo/wallet-core'
import { Description, FieldError, Input, Label, TextField } from 'heroui-native'
import { useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { bitcoinNetworkKindLabels } from '@/common/chain-families/bitcoin/network-kind-labels'
import { ExplorerUrlField } from '@/common/chain-families/network-form/ExplorerUrlField'
import { NetworkFormShell } from '@/common/chain-families/network-form/NetworkFormShell'
import { NetworkKindField } from '@/common/chain-families/network-form/NetworkKindField'
import { NetworkNameField } from '@/common/chain-families/network-form/NetworkNameField'
import { useNetworkFormActions } from '@/common/chain-families/network-form/use-network-form-actions'

import {
  BITCOIN_NETWORK_KIND_ORDER,
  type NetworkFormInput,
  type NetworkFormOutput,
  networkFormDefaultsOf,
  networkFormSchemaOf,
} from './network-form-schema'

type Props = {
  /** The network to edit; without one, the form adds a new network. */
  chain?: ChainRecordOf<'bitcoin'>
  familyName: string
}

/**
 * A Bitcoin network's settings: its Esplora and explorer. Adding also names the network and
 * picks its kind; editing keeps both, saves the settings and can remove a custom network.
 */
export function BitcoinNetworkForm({ chain, familyName }: Props) {
  const { t } = useTranslation()
  // A new network starts from the default settings once; adding reads its id from its Esplora.
  const [base] = useState(() => chain ?? createCustomBitcoinChainRecord(''))
  const isEditing = chain !== undefined

  const formSchema = useMemo(() => networkFormSchemaOf(t, isEditing), [isEditing, t])

  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting, errors },
  } = useForm<NetworkFormInput, unknown, NetworkFormOutput>({
    resolver: zodResolver(formSchema),
    mode: 'onTouched',
    defaultValues: networkFormDefaultsOf(base),
  })
  const isRegtest = useWatch({ control, name: 'network' }) === BITCOIN_NETWORK_KINDS.REGTEST

  const actions = useNetworkFormActions({
    familyName,
    chain,
    isRemovable: isEditing && !isBuiltInBitcoinChainId(chain.id),
    isSubmitting,
    setError,
    backendField: 'esploraUrl',
  })

  const onSubmit = handleSubmit(async values => {
    const draft: ChainDraftOf<'bitcoin'> = {
      family: base.family,
      name: values.name,
      settings: {
        network: values.network,
        esploraUrl: values.esploraUrl,
        ...(values.explorerUrl ? { explorerUrl: values.explorerUrl } : {}),
      },
    }

    await actions.save(draft)
  })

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
                kinds={BITCOIN_NETWORK_KIND_ORDER}
                labels={bitcoinNetworkKindLabels(t)}
                value={value}
                onChange={onChange}
                isDisabled={actions.isBusy}
              />
            )}
          />
        </>
      )}

      <Controller
        control={control}
        name='esploraUrl'
        render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
          <TextField isDisabled={actions.isBusy} isInvalid={!!error}>
            <Label>{t('Esplora URL')}</Label>
            <Input
              ref={ref}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              placeholder='https://blockstream.info/api'
              autoCapitalize='none'
              autoCorrect={false}
              spellCheck={false}
              keyboardType='url'
            />
            {/* The one note a desktop wallet has no need for: loopback on a phone. */}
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
            placeholder='https://blockstream.info/'
          />
        )}
      />
    </NetworkFormShell>
  )
}
