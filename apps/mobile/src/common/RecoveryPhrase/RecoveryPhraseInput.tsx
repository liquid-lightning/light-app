import { keyManagerSecretMaterial } from '@repo/wallet-core'
import * as Clipboard from 'expo-clipboard'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { Button, Input, type InputRef, Label, TextField } from 'heroui-native'
import { type Ref, useImperativeHandle, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Keyboard, View } from 'react-native'
import { z } from 'zod'

import { PHRASE_WORD_INPUT_PROPS } from '@/common/RecoveryPhrase/phrase-word-input-props'
import { emitter } from '@/core'
import { logger } from '@/core/logging'

const log = logger.child({ module: 'recovery-phrase-input' })

const WORD_COUNT = 12

const WHITESPACE = /\s/

/** The value of an untouched phrase: one empty string per word. */
export const EMPTY_PHRASE_WORDS: string[] = Array.from({ length: WORD_COUNT }, () => '')

/**
 * The words of a 12-word recovery phrase. Empty words fail on their own; the
 * phrase is judged only once all 12 are in, so an unfinished phrase never
 * reads as an invalid one.
 */
export function recoveryPhraseWordsSchema(invalidMessage: string) {
  return z
    .array(z.string().trim().min(1))
    .length(WORD_COUNT)
    .refine(
      words =>
        words.some(word => !word.trim()) ||
        keyManagerSecretMaterial.isValidMnemonic(words.join(' ')),
      { message: invalidMessage },
    )
}

export type RecoveryPhraseInputHandle = {
  /** Focuses the first word. */
  focus: () => void
}

type Props = {
  value: string[]
  onValueChange: (words: string[]) => void
  onBlur?: () => void
  isInvalid?: boolean
  ref?: Ref<RecoveryPhraseInputHandle>
}

/**
 * A "Paste phrase" action and one box per word of a 12-word recovery phrase.
 * The screen can't be captured while it is shown.
 */
export function RecoveryPhraseInput({ value, onValueChange, onBlur, isInvalid, ref }: Props) {
  usePreventScreenCapture('recovery-phrase-input')

  const { t } = useTranslation()
  const inputRefs = useRef<(InputRef | null)[]>([])

  useImperativeHandle(ref, () => ({ focus: () => inputRefs.current[0]?.focus() }), [])

  const setWord = (index: number, word: string) => {
    const next = [...value]
    next[index] = word
    onValueChange(next)
  }

  // Text with whitespace (a paste, or a typed space) is a run of words: they
  // fill this box and the ones after it, extra words are dropped, and focus
  // moves to the next empty box, or the last one.
  const spreadWords = (index: number, text: string) => {
    const incoming = keyManagerSecretMaterial.splitMnemonicWords(text).slice(0, WORD_COUNT - index)

    if (incoming.length === 0) {
      setWord(index, '')
      return
    }

    const next = [...value]
    incoming.forEach((word, offset) => {
      next[index + offset] = word
    })
    onValueChange(next)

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

    onValueChange(EMPTY_PHRASE_WORDS.map((_, index) => pasted[index] ?? ''))
    Keyboard.dismiss()

    try {
      await Clipboard.setStringAsync('')
    } catch (error) {
      log.warn('Clearing the clipboard failed', error)
    }
  }

  return (
    <>
      <Button variant='secondary' onPress={() => void pastePhrase()}>
        {t('Paste phrase')}
      </Button>

      <View className='-m-1.5 flex-row flex-wrap'>
        {EMPTY_PHRASE_WORDS.map((_, index) => {
          const isLast = index === WORD_COUNT - 1

          return (
            <View key={index} className='w-1/2 p-1.5'>
              <TextField isInvalid={isInvalid}>
                <Label>{t('Word {{number}}', { number: index + 1 })}</Label>
                <Input
                  {...PHRASE_WORD_INPUT_PROPS}
                  ref={element => {
                    inputRefs.current[index] = element
                  }}
                  value={value[index] ?? ''}
                  onChangeText={text =>
                    WHITESPACE.test(text) ? spreadWords(index, text) : setWord(index, text)
                  }
                  onBlur={onBlur}
                  returnKeyType={isLast ? 'done' : 'next'}
                  submitBehavior={isLast ? 'blurAndSubmit' : 'submit'}
                  onSubmitEditing={() => inputRefs.current[index + 1]?.focus()}
                />
              </TextField>
            </View>
          )
        })}
      </View>
    </>
  )
}
