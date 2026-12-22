import { zodResolver } from '@hookform/resolvers/zod'
import { Button, FieldError } from 'heroui-native'
import { EraserIcon } from 'lucide-react-native'
import { useMemo, useRef } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { OnboardingPage } from '@/app-screens/onboarding/components/OnboardingPage'
import {
  EMPTY_PHRASE_WORDS,
  RecoveryPhraseInput,
  type RecoveryPhraseInputHandle,
  recoveryPhraseWordsSchema,
  useInvalidWordMessage,
} from '@/common/RecoveryPhrase/RecoveryPhraseInput'
import { walletSessionStore } from '@/store/modules/wallet-session'
import UiButtonForeground from '@/ui/UiButton/foreground'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

export default function ImportPhrase() {
  const { t } = useTranslation()

  const formSchema = useMemo(
    () => z.object({ words: recoveryPhraseWordsSchema(t('This recovery phrase is invalid.')) }),
    [t],
  )

  const {
    control,
    reset,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { words: EMPTY_PHRASE_WORDS },
  })

  const phraseInputRef = useRef<RecoveryPhraseInputHandle>(null)

  const words = useWatch({ control, name: 'words' })
  const isEmpty = words.every(word => !word)
  // One line for the phrase: a word that can't be one, until every word is in
  // and the phrase as a whole is checked.
  const invalidWordMessage = useInvalidWordMessage(words)
  const phraseError = errors.words?.message ?? invalidWordMessage

  const clearPhrase = () => {
    reset({ words: EMPTY_PHRASE_WORDS })
    // Right after a reset, RHF's `setFocus` finds no ref for the field: the input's own handle focuses it.
    phraseInputRef.current?.focus()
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
          {/* In the footer, so it shows above the keyboard while the boxes scroll under it. */}
          <FieldError isInvalid={Boolean(phraseError)} className='text-center'>
            {phraseError}
          </FieldError>
          <View className='flex-row justify-center'>
            <Button variant='ghost' size='sm' isDisabled={isEmpty} onPress={clearPhrase}>
              <UiLucideIcon as={EraserIcon} size={16} className='text-foreground' />
              <Button.Label>{t('Clear phrase')}</Button.Label>
            </Button>
          </View>
          <UiButtonForeground size='lg' isDisabled={!isValid} onPress={() => void onSubmit()}>
            {t('Continue')}
          </UiButtonForeground>
        </>
      }
    >
      <Controller
        control={control}
        name='words'
        render={({ field: { value, onChange, onBlur, ref } }) => (
          <RecoveryPhraseInput
            // The keyboard is up as the step opens, on the first word.
            autoFocus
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
    </OnboardingPage>
  )
}
