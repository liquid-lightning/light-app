import { entropyToMnemonic, validateMnemonic } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'

import type { CryptoPort } from '../../ports'

export const MNEMONIC_STRENGTH_BITS = 128
export const MNEMONIC_WORD_COUNT = 12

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

function isValidMnemonic(mnemonic: string): boolean {
  return (
    splitMnemonicWords(mnemonic).length === MNEMONIC_WORD_COUNT &&
    validateMnemonic(normalizeMnemonic(mnemonic), wordlist)
  )
}

export const keyManagerSecretMaterial = {
  generateMnemonic: generateMnemonicPhrase,
  isValidMnemonic,
  normalizeMnemonic,
  splitMnemonicWords,
}
