import { zodResolver } from '@hookform/resolvers/zod'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { InputGroup, type InputRef, TextField } from 'heroui-native'
import { CircleCheckIcon } from 'lucide-react-native'
import { useMemo, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { useGeneratedPhrase } from '@/app-screens/onboarding/components/GeneratedPhraseProvider'
import { OnboardingPage } from '@/app-screens/onboarding/components/OnboardingPage'
import { PHRASE_WORD_INPUT_PROPS } from '@/common/RecoveryPhrase/phrase-word-input-props'
import { walletSessionStore } from '@/store/modules/wallet-session'
import UiButtonForeground from '@/ui/UiButton/foreground'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

const VERIFIED_WORD_COUNT = 3

/**
 * Distinct word positions, ascending: a partial Fisher-Yates shuffle over the
 * phrase's indexes driven by the platform CSPRNG.
 */
function pickVerifiedPositions(wordCount: number): number[] {
  const indexes = Array.from({ length: wordCount }, (_, index) => index)
  const random = globalThis.crypto.getRandomValues(new Uint32Array(VERIFIED_WORD_COUNT))

  random.forEach((value, step) => {
    const swapWith = step + (value % (wordCount - step))
    ;[indexes[step], indexes[swapWith]] = [indexes[swapWith], indexes[step]]
  })

  return indexes.slice(0, VERIFIED_WORD_COUNT).sort((a, b) => a - b)
}

const isWordMatch = (answer: string, word: string | undefined) =>
  word !== undefined && answer.trim().toLowerCase() === word

export default function VerifyPhrase() {
  usePreventScreenCapture('verify-phrase')

  const { t } = useTranslation()
  const { phrase, words } = useGeneratedPhrase()

  // Picked once per mount: going back to the phrase unmounts this screen, so
  // returning asks for a new set of words.
  const [positions] = useState(() => pickVerifiedPositions(words.length))
  const inputRefs = useRef<(InputRef | null)[]>([])

  const formSchema = useMemo(
    () =>
      z.object({
        answers: z
          .array(z.string())
          .refine(answers =>
            answers.every((answer, row) => isWordMatch(answer, words[positions[row] ?? -1])),
          ),
      }),
    [positions, words],
  )

  const {
    control,
    handleSubmit,
    formState: { isValid },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { answers: positions.map(() => '') },
  })

  const answers = useWatch({ control, name: 'answers' })

  // The phrase comes from memory, not from the answers: they only prove it was
  // saved. The wallet is stored once local auth is set up.
  const onSubmit = handleSubmit(() => {
    walletSessionStore.stagePendingWallet(phrase)
  })

  return (
    <OnboardingPage
      title={t('Confirm the phrase')}
      description={t('Enter the requested words to confirm the phrase is saved.')}
      footer={
        <UiButtonForeground size='lg' isDisabled={!isValid} onPress={() => void onSubmit()}>
          {t('Continue')}
        </UiButtonForeground>
      }
    >
      {/* The same numbered tiles as the phrase on the previous step. */}
      <View className='gap-2'>
        {positions.map((position, row) => {
          const word = words[position]
          const number = position + 1
          const isLastRow = row === positions.length - 1
          const isMatch = isWordMatch(answers[row] ?? '', word)

          return (
            <Controller
              key={position}
              control={control}
              name={`answers.${row}`}
              render={({ field: { value, onChange, onBlur, ref } }) => (
                <TextField>
                  <InputGroup>
                    <InputGroup.Prefix isDecorative>
                      <UiText variant='label-medium' className='text-muted w-5 text-right'>
                        {number}
                      </UiText>
                    </InputGroup.Prefix>
                    <InputGroup.Input
                      {...PHRASE_WORD_INPUT_PROPS}
                      ref={element => {
                        ref(element)
                        inputRefs.current[row] = element
                      }}
                      // The keyboard is up as the step opens, on the first word.
                      autoFocus={row === 0}
                      accessibilityLabel={t('Word {{number}}', { number })}
                      className='font-display text-[17px]'
                      value={value}
                      onChangeText={text => {
                        onChange(text)
                        // A right word moves on to the next, so the three go in one run.
                        if (!isLastRow && isWordMatch(text, word)) {
                          inputRefs.current[row + 1]?.focus()
                        }
                      }}
                      onBlur={onBlur}
                      returnKeyType={isLastRow ? 'done' : 'next'}
                      submitBehavior={isLastRow ? 'blurAndSubmit' : 'submit'}
                      // Done on the last word is Continue.
                      onSubmitEditing={() => {
                        if (isLastRow) void onSubmit()
                        else inputRefs.current[row + 1]?.focus()
                      }}
                    />
                    {isMatch && (
                      <InputGroup.Suffix accessible accessibilityLabel={t('Correct')}>
                        <UiLucideIcon as={CircleCheckIcon} className='text-success' size={18} />
                      </InputGroup.Suffix>
                    )}
                  </InputGroup>
                </TextField>
              )}
            />
          )
        })}
      </View>
    </OnboardingPage>
  )
}
