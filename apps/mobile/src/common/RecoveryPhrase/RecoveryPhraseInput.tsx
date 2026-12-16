import { keyManagerSecretMaterial } from '@repo/wallet-core'
import * as Clipboard from 'expo-clipboard'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { Button, Input, type InputRef, Label, Tabs, TextField } from 'heroui-native'
import { type Ref, useImperativeHandle, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Keyboard, View } from 'react-native'
import { z } from 'zod'

import { PHRASE_WORD_INPUT_PROPS } from '@/common/RecoveryPhrase/phrase-word-input-props'
import { emitter } from '@/core'
import { logger } from '@/core/logging'

const log = logger.child({ module: 'recovery-phrase-input' })

const WHITESPACE = /\s/

const emptyWords = (count: number) => Array.from({ length: count }, () => '')

/** The value of an untouched phrase: one empty string per word of the shortest length. */
export const EMPTY_PHRASE_WORDS: string[] = emptyWords(keyManagerSecretMaterial.wordCounts[0])

/** A whole phrase's length (light-app `OnboardingFlow.kt:282-372`), when that many words are one. */
const wholePhraseCount = (count: number) =>
  keyManagerSecretMaterial.wordCounts.find(wordCount => wordCount === count)

/**
 * The words of a 12- or 24-word recovery phrase, its checksum checked at its
 * length. Empty words fail on their own; the phrase is judged only once every
 * word is in, so an unfinished phrase never reads as an invalid one.
 */
export function recoveryPhraseWordsSchema(invalidMessage: string) {
  return z
    .array(z.string().trim().min(1))
    .refine(words => wholePhraseCount(words.length) !== undefined)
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
 * A choice of 12 or 24 words, a "Paste phrase" action and one box per word.
 * The screen can't be captured while it is shown.
 */
export function RecoveryPhraseInput({ value, onValueChange, onBlur, isInvalid, ref }: Props) {
  usePreventScreenCapture('recovery-phrase-input')

  const { t } = useTranslation()
  const inputRefs = useRef<(InputRef | null)[]>([])
  const wordCount = value.length

  // A whole phrase fills every box from the first and sets the length to its
  // own; any other run keeps the length and is cut to it.
  const fillPhrase = (words: string[]) => {
    const count = wholePhraseCount(words.length) ?? wordCount
    onValueChange(emptyWords(count).map((_, index) => words[index] ?? ''))
  }

  useImperativeHandle(ref, () => ({ focus: () => inputRefs.current[0]?.focus() }), [])

  const setWord = (index: number, word: string) => {
    const next = [...value]
    next[index] = word
    onValueChange(next)
  }

  // Text with whitespace (a paste, or a typed space) is a run of words. A whole
  // phrase fills from the first box whichever box took it (light-app
  // `OnboardingFlow.kt:293-314`); a shorter run fills this box and the ones
  // after it, extra words dropped. Focus moves to the next empty box, or the last.
  const spreadWords = (index: number, text: string) => {
    const words = keyManagerSecretMaterial.splitMnemonicWords(text)

    if (words.length === 0) {
      setWord(index, '')
      return
    }

    if (wholePhraseCount(words.length) !== undefined) {
      fillPhrase(words)
      Keyboard.dismiss()
      return
    }

    const incoming = words.slice(0, wordCount - index)

    const next = [...value]
    incoming.forEach((word, offset) => {
      next[index + offset] = word
    })
    onValueChange(next)

    const nextEmpty = next.findIndex((word, position) => position >= index && !word)
    inputRefs.current[nextEmpty === -1 ? wordCount - 1 : nextEmpty]?.focus()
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

    const pasted = keyManagerSecretMaterial.splitMnemonicWords(clipboardText)

    if (pasted.length === 0) {
      void emitter.emit('warning', { message: t('The clipboard has no recovery phrase.') })
      return
    }

    fillPhrase(pasted)
    Keyboard.dismiss()

    try {
      await Clipboard.setStringAsync('')
    } catch (error) {
      log.warn('Clearing the clipboard failed', error)
    }
  }

  return (
    <>
      {/* Switching the length keeps the words typed so far that still fit. */}
      <Tabs
        value={String(wordCount)}
        onValueChange={count =>
          onValueChange(emptyWords(Number(count)).map((_, index) => value[index] ?? ''))
        }
      >
        <Tabs.List>
          <Tabs.Indicator />
          {keyManagerSecretMaterial.wordCounts.map(count => (
            <Tabs.Trigger key={count} value={String(count)}>
              <Tabs.Label>{t('{{count}} words', { count })}</Tabs.Label>
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </Tabs>

      <Button variant='secondary' onPress={() => void pastePhrase()}>
        {t('Paste phrase')}
      </Button>

      <View className='-m-1.5 flex-row flex-wrap'>
        {emptyWords(wordCount).map((_, index) => {
          const isLast = index === wordCount - 1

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
