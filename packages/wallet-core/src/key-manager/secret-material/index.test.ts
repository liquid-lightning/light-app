import { describe, expect, test } from 'bun:test'

import { keyManagerSecretMaterial } from './index'

describe('a recovery phrase', () => {
  test('is valid with 12 words', () => {
    expect(
      keyManagerSecretMaterial.isValidMnemonic(
        keyManagerSecretMaterial.generateMnemonic(globalThis.crypto),
      ),
    ).toBe(true)
  })

  test('is valid with 24 words when the checksum holds', () => {
    expect(keyManagerSecretMaterial.isValidMnemonic(`${'abandon '.repeat(23)}art`)).toBe(true)
    expect(keyManagerSecretMaterial.isValidMnemonic(`${'abandon '.repeat(23)}abandon`)).toBe(false)
  })

  test('is rejected with another word count, even when the checksum holds', () => {
    // 18 words: a valid BIP-39 phrase, but neither 12 nor 24.
    expect(keyManagerSecretMaterial.isValidMnemonic(`${'abandon '.repeat(17)}agent`)).toBe(false)
  })

  test('is normalized and split regardless of spacing and case', () => {
    const messy = '  Abandon\tabandon \n ABOUT  '

    expect(keyManagerSecretMaterial.normalizeMnemonic(messy)).toBe('abandon abandon about')
    expect(keyManagerSecretMaterial.splitMnemonicWords(messy)).toEqual([
      'abandon',
      'abandon',
      'about',
    ])
    expect(keyManagerSecretMaterial.splitMnemonicWords('   ')).toEqual([])
  })
})
