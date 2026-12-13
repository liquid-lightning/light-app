import { zodResolver } from '@hookform/resolvers/zod'
import { keyManagerSecretMaterial } from '@repo/wallet-core'
import * as Clipboard from 'expo-clipboard'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { Button, FieldError, Input, type InputRef, Label, TextField } from 'heroui-native'
import { useMemo, useRef } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Keyboard, View } from 'react-native'
import { z } from 'zod'

import { OnboardingPage } from '@/app-screens/onboarding/components/OnboardingPage'
import { PHRASE_WORD_INPUT_PROPS } from '@/app-screens/onboarding/phrase-word-input-props'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { walletSessionStore } from '@/store/modules/wallet-session'

const log = logger.child({ module: 'import-phrase' })

const WORD_COUNT = 12

const EMPTY_WORDS = Array.from({ length: WORD_COUNT }, () => '')

const WHITESPACE = /\s/

export default function ImportPhrase() {
  usePreventScreenCapture('import-phrase')

  const { t } = useTranslation()
  const inputRefs = useRef<(InputRef | null)[]>([])

  // Empty words fail on their own; the phrase is judged only once all 12 are
  // in, so an unfinished phrase never reads as an invalid one.
  const formSchema = useMemo(
    () =>
      z.object({
        words: z
          .array(z.string().trim().min(1))
          .length(WORD_COUNT)
          .refine(
            words =>
              words.some(word => !word.trim()) ||
              keyManagerSecretMaterial.isValidMnemonic(words.join(' ')),
            { message: t('This recovery phrase is invalid.') },
          ),
      }),
    [t],
  )

  const {
    control,
    getValues,
    setValue,
    reset,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { words: EMPTY_WORDS },
  })

  const words = useWatch({ control, name: 'words' })
  const isEmpty = words.every(word => !word)
  const invalidPhraseMessage = errors.words?.message

  // Text with whitespace (a paste, or a typed space) is a run of words: they
  // fill this box and the ones after it, extra words are dropped, and focus
  // moves to the next empty box, or the last one.
  const spreadWords = (index: number, text: string) => {
    const incoming = keyManagerSecretMaterial.splitMnemonicWords(text).slice(0, WORD_COUNT - index)
    const next = [...getValues('words')]

    if (incoming.length === 0) {
      next[index] = ''
      setValue('words', next, { shouldValidate: true, shouldDirty: true })
      return
    }

    incoming.forEach((word, offset) => {
      next[index + offset] = word
    })
    setValue('words', next, { shouldValidate: true, shouldDirty: true })

    const nextEmpty = next.findIndex((word, position) => position >= index && !word)
    inputRefs.current[nextEmpty === -1 ? WORD_COUNT - 1 : nextEmpty]?.focus()
  }

  // A pasted phrase replaces whatever was typed. The clipboard is cleared once
  // the words are in, so the phrase does not linger for other apps to read.
  const pastePhrase = async () => {
    let clipboardText: string

    try {
      clipboardText = await Clipboard.getStringAsync()
    } catch (error) {
      log.error('Reading the clipboard failed', error)
      void emitter.emit('error', { message: t("Couldn't paste the phrase.") })
      return
    }

    const pasted = keyManagerSecretMaterial.splitMnemonicWords(clipboardText).slice(0, WORD_COUNT)

    if (pasted.length === 0) {
      void emitter.emit('warning', { message: t('The clipboard has no recovery phrase.') })
      return
    }

    setValue(
      'words',
      EMPTY_WORDS.map((_, index) => pasted[index] ?? ''),
      { shouldValidate: true, shouldDirty: true },
    )
    Keyboard.dismiss()

    try {
      await Clipboard.setStringAsync('')
    } catch (error) {
      log.warn('Clearing the clipboard failed', error)
    }
  }

  const clearPhrase = () => {
    reset({ words: EMPTY_WORDS })
    inputRefs.current[0]?.focus()
  }

  // The wallet is stored once local auth is set up.
  const onSubmit = handleSubmit(values => {
    walletSessionStore.stagePendingWallet(values.words.join(' '))
  })

  return (
    <OnboardingPage
      title={t('Import wallet')}
      description={t(
        'Enter or paste the 12-word recovery phrase. The phrase never leaves this device.',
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
      <Button variant='secondary' onPress={() => void pastePhrase()}>
        {t('Paste phrase')}
      </Button>

      <View className='-m-1.5 flex-row flex-wrap'>
        {EMPTY_WORDS.map((_, index) => {
          const isLast = index === WORD_COUNT - 1

          return (
            <View key={index} className='w-1/2 p-1.5'>
              <Controller
                control={control}
                name={`words.${index}`}
                render={({ field: { value, onChange, onBlur, ref } }) => (
                  <TextField isInvalid={Boolean(invalidPhraseMessage)}>
                    <Label>{t('Word {{number}}', { number: index + 1 })}</Label>
                    <Input
                      {...PHRASE_WORD_INPUT_PROPS}
                      ref={element => {
                        ref(element)
                        inputRefs.current[index] = element
                      }}
                      value={value}
                      onChangeText={text =>
                        WHITESPACE.test(text) ? spreadWords(index, text) : onChange(text)
                      }
                      onBlur={onBlur}
                      returnKeyType={isLast ? 'done' : 'next'}
                      submitBehavior={isLast ? 'blurAndSubmit' : 'submit'}
                      onSubmitEditing={() => inputRefs.current[index + 1]?.focus()}
                    />
                  </TextField>
                )}
              />
            </View>
          )
        })}
      </View>

      <FieldError isInvalid={Boolean(invalidPhraseMessage)}>{invalidPhraseMessage}</FieldError>
    </OnboardingPage>
  )
}
