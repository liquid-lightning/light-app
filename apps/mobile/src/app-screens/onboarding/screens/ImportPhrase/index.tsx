import { zodResolver } from '@hookform/resolvers/zod'
import { Button, FieldError } from 'heroui-native'
import { useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { OnboardingPage } from '@/app-screens/onboarding/components/OnboardingPage'
import {
  EMPTY_PHRASE_WORDS,
  RecoveryPhraseInput,
  recoveryPhraseWordsSchema,
} from '@/common/RecoveryPhrase/RecoveryPhraseInput'
import { walletSessionStore } from '@/store/modules/wallet-session'

export default function ImportPhrase() {
  const { t } = useTranslation()

  const formSchema = useMemo(
    () => z.object({ words: recoveryPhraseWordsSchema(t('This recovery phrase is invalid.')) }),
    [t],
  )

  const {
    control,
    reset,
    setFocus,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { words: EMPTY_PHRASE_WORDS },
  })

  const words = useWatch({ control, name: 'words' })
  const isEmpty = words.every(word => !word)
  const invalidPhraseMessage = errors.words?.message

  const clearPhrase = () => {
    reset({ words: EMPTY_PHRASE_WORDS })
    setFocus('words')
  }

  // The wallet is stored once local auth is set up.
  const onSubmit = handleSubmit(values => {
    walletSessionStore.stagePendingWallet(values.words.join(' '))
  })

  return (
    <OnboardingPage
      title={t('Import wallet')}
      description={t(
        'Enter or paste the 12- or 24-word recovery phrase. The phrase never leaves this device.',
      )}
      footer={
        <>
          <Button variant='secondary' isDisabled={isEmpty} onPress={clearPhrase}>
            {t('Clear phrase')}
          </Button>
          <Button size='lg' isDisabled={!isValid} onPress={() => void onSubmit()}>
            {t('Continue')}
          </Button>
        </>
      }
    >
      <Controller
        control={control}
        name='words'
        render={({ field: { value, onChange, onBlur, ref } }) => (
          <RecoveryPhraseInput
            ref={ref}
            value={value}
            onValueChange={onChange}
            onBlur={onBlur}
            isInvalid={Boolean(invalidPhraseMessage)}
          />
        )}
      />

      <FieldError isInvalid={Boolean(invalidPhraseMessage)}>{invalidPhraseMessage}</FieldError>
    </OnboardingPage>
  )
}
