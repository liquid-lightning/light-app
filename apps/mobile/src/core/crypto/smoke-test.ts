import QuickCrypto from 'react-native-quick-crypto'

import { logger } from '@/core/logging'

const log = logger.child({ module: 'crypto-smoke-test' })

/** SHA-256 of "abc" — a published vector, so the result is verifiable, not merely non-empty. */
const SHA256_ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const RANDOM_BYTE_COUNT = 32
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const RSA_MODULUS_BITS = 2048

export type CryptoSmokeTestResult = {
  ok: boolean
  detail: string
}

/**
 * Exercises the native crypto implementation end to end: a known-answer hash,
 * the `globalThis.crypto.getRandomValues` that replaced the
 * react-native-get-random-values polyfill, and UUID generation.
 *
 * The known vector is the point — a hash that merely returned *some* bytes
 * would pass even with a broken implementation.
 */
export function runCryptoSmokeTest(): CryptoSmokeTestResult {
  try {
    const digest = QuickCrypto.createHash('sha256').update('abc').digest('hex')

    if (digest !== SHA256_ABC) {
      return { ok: false, detail: `SHA-256 mismatch: got ${digest.slice(0, 16)}...` }
    }

    // install() puts the native implementation on the global, so this is what
    // @noble/*, ethers and uuid reach for.
    const filled = globalThis.crypto.getRandomValues(new Uint8Array(RANDOM_BYTE_COUNT))
    if (filled.every(byte => byte === 0)) {
      return { ok: false, detail: 'getRandomValues returned all zeroes.' }
    }

    const uuid = QuickCrypto.randomUUID()
    if (!UUID_V4.test(uuid)) {
      return { ok: false, detail: `randomUUID returned a malformed value: ${uuid}` }
    }

    // Proof the global is quick-crypto's and not a runtime-provided Web Crypto:
    // `createHash` is Node's API and does not exist on the Web Crypto standard,
    // so a built-in `crypto` would not have it.
    const nodeApiOnGlobal =
      typeof (globalThis.crypto as unknown as { createHash?: unknown }).createHash === 'function'

    if (!nodeApiOnGlobal) {
      return { ok: false, detail: 'globalThis.crypto is not the quick-crypto implementation.' }
    }

    // RSA keygen and a sign/verify round trip. This is the strongest native
    // signal available from JS: generating a 2048-bit key and producing a
    // verifiable signature needs the OpenSSL backend, and a pure-JS fallback
    // would take orders of magnitude longer than the timing below.
    const startedAt = Date.now()
    const { publicKey, privateKey } = QuickCrypto.generateKeyPairSync('rsa', {
      modulusLength: RSA_MODULUS_BITS,
    })
    const keygenMs = Date.now() - startedAt

    const message = 'react-native-quick-crypto smoke test'
    const signature = QuickCrypto.createSign('SHA256').update(message).sign(privateKey)
    const verified = QuickCrypto.createVerify('SHA256').update(message).verify(publicKey, signature)

    if (!verified) {
      return { ok: false, detail: 'RSA signature failed to verify.' }
    }

    // A signature must not verify against different data.
    const tampered = QuickCrypto.createVerify('SHA256')
      .update(`${message}!`)
      .verify(publicKey, signature)

    if (tampered) {
      return { ok: false, detail: 'RSA verified a signature over tampered data.' }
    }

    return {
      ok: true,
      detail: `SHA-256 vector matched, RNG and v4 UUID OK, RSA-${RSA_MODULUS_BITS} keygen ${keygenMs}ms with sign/verify round trip.`,
    }
  } catch (error) {
    log.error('Crypto smoke test failed', error)

    return {
      ok: false,
      detail: error instanceof Error ? error.message : 'Unknown crypto failure.',
    }
  }
}
