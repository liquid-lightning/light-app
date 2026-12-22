import { zodResolver } from '@hookform/resolvers/zod'
import { keyManagerSecretMaterial } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Button, FieldError, Input, Label, TextField } from 'heroui-native'
import { useMemo, useRef } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { walletMutations } from '@/api/modules/wallet'
import { MAX_ACCOUNT_NAME_LENGTH } from '@/app-screens/app/account-name'
import {
  EMPTY_PHRASE_WORDS,
  RecoveryPhraseInput,
  type RecoveryPhraseInputHandle,
  recoveryPhraseWordsSchema,
  useInvalidWordMessage,
} from '@/common/RecoveryPhrase/RecoveryPhraseInput'
import { emitter } from '@/core'
import UiButtonPending from '@/ui/UiButton/pending'

/** Adds an account from another wallet's 12- or 24-word recovery phrase. */
export function ImportAccountForm() {
  const { t } = useTranslation()
  const importAccount = useMutation(walletMutations.importAccount())

  const formSchema = useMemo(
    () =>
      z.object({
        name: z.string().trim().max(MAX_ACCOUNT_NAME_LENGTH, t('The name is too long.')),
        words: recoveryPhraseWordsSchema(t('This recovery phrase is invalid.')),
      }),
    [t],
  )

  const {
    control,
    resetField,
    setFocus,
    handleSubmit,
    formState: { isValid, isSubmitting, errors },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { name: '', words: EMPTY_PHRASE_WORDS },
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

  // The phrase is checked before submit, so the core's own refusal of it
  // cannot reach the user; any failure gets a localized message and the
  // mutation cache records it. The phrase itself is never logged.
  const onSubmit = handleSubmit(async values => {
    try {
      await importAccount.mutateAsync({
        mnemonic: keyManagerSecretMaterial.normalizeMnemonic(values.words.join(' ')),
        // An empty name lets the core call it "Imported account".
        name: values.name || undefined,
      })
    } catch {
      // A failed import must not keep the phrase in the mutation cache while the form stays open.
      importAccount.reset()
      void emitter.emit('error', { message: t("Couldn't import the account. Try again.") })
      return
    }

    router.back()
  })

  const isPending = isSubmitting || importAccount.isPending

  return (
    <View className='gap-6'>
      <Controller
        control={control}
        name='name'
        render={({ field: { value, onChange, onBlur, ref } }) => (
          <TextField isDisabled={isPending} isInvalid={!!errors.name}>
            <Label>{t('Name (optional)')}</Label>
            <Input
              ref={ref}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              placeholder={t('Imported account')}
              maxLength={MAX_ACCOUNT_NAME_LENGTH}
              returnKeyType='next'
              onSubmitEditing={() => setFocus('words')}
            />
            <FieldError>{errors.name?.message}</FieldError>
          </TextField>
        )}
      />

      <View className='gap-4'>
        <Label>{t('Recovery phrase')}</Label>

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

        <FieldError isInvalid={Boolean(phraseError)}>{phraseError}</FieldError>

        <Button variant='secondary' isDisabled={isPhraseEmpty || isPending} onPress={clearPhrase}>
          {t('Clear phrase')}
        </Button>
      </View>

      <UiButtonPending
        size='lg'
        isPending={isPending}
        isDisabled={!isValid}
        onPress={() => void onSubmit()}
      >
        {t('Import account')}
      </UiButtonPending>
    </View>
  )
}
