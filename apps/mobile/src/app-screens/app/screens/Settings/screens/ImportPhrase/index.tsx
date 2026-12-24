import { zodResolver } from '@hookform/resolvers/zod'
import { keyManagerSecretMaterial, type WalletId } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Button, FieldError } from 'heroui-native'
import { EraserIcon } from 'lucide-react-native'
import { useMemo, useRef } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { walletMutations, walletQueries } from '@/api/modules/wallet'
import {
  EMPTY_PHRASE_WORDS,
  RecoveryPhraseInput,
  type RecoveryPhraseInputHandle,
  recoveryPhraseWordsSchema,
  useInvalidWordMessage,
} from '@/common/RecoveryPhrase/RecoveryPhraseInput'
import { listWallets } from '@/common/wallets'
import { emitter } from '@/core'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

/** Adds another wallet's 12- or 24-word recovery phrase, with its first account. */
export default function ImportPhrase() {
  const { t } = useTranslation()
  const accounts = useQuery(walletQueries.accounts())
  const importAccount = useMutation(walletMutations.importAccount())

  const formSchema = useMemo(
    () => z.object({ words: recoveryPhraseWordsSchema(t('This recovery phrase is invalid.')) }),
    [t],
  )

  const {
    control,
    resetField,
    setError,
    handleSubmit,
    formState: { isValid, isSubmitting, errors },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { words: EMPTY_PHRASE_WORDS },
  })

  const phraseInputRef = useRef<RecoveryPhraseInputHandle>(null)

  const words = useWatch({ control, name: 'words' })
  const isPhraseEmpty = words.every(word => !word)
  // One line for the phrase: a word that can't be one, until every word is in
  // and the phrase as a whole is checked.
  const invalidWordMessage = useInvalidWordMessage(words)
  const phraseError = errors.words?.message ?? invalidWordMessage

  const clearPhrase = () => {
    resetField('words')
    // Right after a reset, RHF's `setFocus` finds no ref for the field: the input's own handle focuses it.
    phraseInputRef.current?.focus()
  }

  const numberOf = (walletId: WalletId) =>
    accounts.data && listWallets(accounts.data).find(wallet => wallet.walletId === walletId)?.number

  // The phrase is checked before submit, so the core refuses only one already on the
  // device; any failure gets a localized message and the mutation cache records it.
  // The phrase itself is never logged.
  const onSubmit = handleSubmit(async values => {
    try {
      const result = await importAccount.mutateAsync({
        mnemonic: keyManagerSecretMaterial.normalizeMnemonic(values.words.join(' ')),
      })

      if (result.status === 'exists') {
        // The phrase must not stay in the mutation cache while the form stays open.
        importAccount.reset()
        setError('words', {
          message: t('This recovery phrase is already added as Phrase {{number}}.', {
            number: numberOf(result.walletId),
          }),
        })
      } else {
        router.back()
      }
    } catch {
      importAccount.reset()
      void emitter.emit('error', { message: t("Couldn't import the account. Try again.") })
    }
  })

  const isPending = isSubmitting || importAccount.isPending

  return (
    <UiPage
      isKeyboardAware
      // Room for the footer: the last words are typed with Import in view.
      keyboardBottomOffset={180}
      footer={
        <>
          <FieldError isInvalid={Boolean(phraseError)} className='text-center'>
            {phraseError}
          </FieldError>
          <View className='flex-row justify-center'>
            <Button
              variant='ghost'
              size='sm'
              isDisabled={isPhraseEmpty || isPending}
              onPress={clearPhrase}
            >
              <UiLucideIcon as={EraserIcon} size={16} className='text-foreground' />
              <Button.Label>{t('Clear phrase')}</Button.Label>
            </Button>
          </View>
          <UiButtonPending
            size='lg'
            isPending={isPending}
            // An error of the submit itself stands until the words change.
            isDisabled={!isValid || Boolean(errors.words)}
            onPress={() => void onSubmit()}
          >
            {t('Import')}
          </UiButtonPending>
        </>
      }
    >
      <UiText variant='body-medium' className='text-muted'>
        {t(
          'Enter or paste the 12- or 24-word recovery phrase. The phrase never leaves this device.',
        )}
      </UiText>
      <Controller
        control={control}
        name='words'
        render={({ field: { value, onChange, onBlur, ref } }) => (
          <RecoveryPhraseInput
            ref={handle => {
              ref(handle)
              phraseInputRef.current = handle
            }}
            value={value}
            onValueChange={onChange}
            onBlur={onBlur}
            isInvalid={Boolean(errors.words?.message)}
          />
        )}
      />
    </UiPage>
  )
}
