import { entropyToMnemonic, validateMnemonic } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'

import type { CryptoPort } from '../../ports'

/** A created phrase: 12 words. */
export const MNEMONIC_STRENGTH_BITS = 128
/** What import and restore take, as light-app's restore (`OnboardingFlow.kt:282`). */
export const MNEMONIC_WORD_COUNTS = [12, 24] as const

/** A new 12-word English BIP-39 phrase from `CryptoPort.getRandomValues` entropy. */
function generateMnemonicPhrase(crypto: Pick<CryptoPort, 'getRandomValues'>): string {
  return entropyToMnemonic(
    crypto.getRandomValues(new Uint8Array(MNEMONIC_STRENGTH_BITS / 8)),
    wordlist,
  )
}

function normalizeMnemonic(mnemonic: string): string {
  return mnemonic.trim().replace(/\s+/g, ' ').toLowerCase()
}

function splitMnemonicWords(mnemonic: string): string[] {
  const normalized = normalizeMnemonic(mnemonic)

  return normalized.length === 0 ? [] : normalized.split(' ')
}

/** The first index of the sorted English list whose word is not before `word`. */
function lowerBound(word: string): number {
  let low = 0
  let high = wordlist.length

  while (low < high) {
    const middle = (low + high) >>> 1
    if (wordlist[middle]! < word) low = middle + 1
    else high = middle
  }

  return low
}

/** Whether `text` can still become a word of the English list: it is one, or one starts with it. */
function isMnemonicWordPrefix(text: string): boolean {
  const word = text.trim().toLowerCase()

  return wordlist[lowerBound(word)]?.startsWith(word) ?? false
}

/**
 * Whether `text` is a word of the English list that starts no other word, so
 * typing on cannot mean another one: `actual` is, `act` is not (`action`).
 */
function isFinalMnemonicWord(text: string): boolean {
  const word = text.trim().toLowerCase()
  const index = lowerBound(word)

  return wordlist[index] === word && !(wordlist[index + 1]?.startsWith(word) ?? false)
}

/** A 12- or 24-word English BIP-39 phrase with a valid checksum. */
function isValidMnemonic(mnemonic: string): boolean {
  const count = splitMnemonicWords(mnemonic).length

  return (
    MNEMONIC_WORD_COUNTS.some(allowed => allowed === count) &&
    validateMnemonic(normalizeMnemonic(mnemonic), wordlist)
  )
}

export const keyManagerSecretMaterial = {
  generateMnemonic: generateMnemonicPhrase,
  isFinalMnemonicWord,
  isMnemonicWordPrefix,
  isValidMnemonic,
  normalizeMnemonic,
  splitMnemonicWords,
  /** The word counts `isValidMnemonic` takes. */
  wordCounts: MNEMONIC_WORD_COUNTS,
}
