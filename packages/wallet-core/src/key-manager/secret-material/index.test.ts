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

  test('word is a prefix while it can still become a word of the list', () => {
    expect(keyManagerSecretMaterial.isMnemonicWordPrefix('ab')).toBe(true)
    expect(keyManagerSecretMaterial.isMnemonicWordPrefix('abandon')).toBe(true)
    expect(keyManagerSecretMaterial.isMnemonicWordPrefix(' ZOO ')).toBe(true)
    expect(keyManagerSecretMaterial.isMnemonicWordPrefix('zooo')).toBe(false)
    expect(keyManagerSecretMaterial.isMnemonicWordPrefix('xq')).toBe(false)
  })

  test('word is final only when no longer word of the list starts with it', () => {
    // `act` starts `action`, `actor`, `actress` and `actual`.
    expect(keyManagerSecretMaterial.isFinalMnemonicWord('act')).toBe(false)
    expect(keyManagerSecretMaterial.isFinalMnemonicWord('actual')).toBe(true)
    // The first and last words of the list.
    expect(keyManagerSecretMaterial.isFinalMnemonicWord('abandon')).toBe(true)
    expect(keyManagerSecretMaterial.isFinalMnemonicWord('Zoo')).toBe(true)
    expect(keyManagerSecretMaterial.isFinalMnemonicWord('acti')).toBe(false)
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
