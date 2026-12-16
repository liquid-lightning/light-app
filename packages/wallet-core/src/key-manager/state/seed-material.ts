import { entropyToMnemonic, validateMnemonic } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'

import type { KeySourceId } from '../../accounts/account-registry/model/identifiers'
import { base64ToBytes } from '../../shared/base64'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcResourceUnavailableError,
} from '../../wallet-rpc/errors'
import type { KeyManagerState } from '../types'

/** The seed material of the device's first wallet (the local root key source). */
export function getLocalRootSeedMaterial(state: KeyManagerState): string {
  const keySource = Object.values(state.accountModel.keySources).find(
    record => record.kind === 'local-root' && record.material.kind === 'seed',
  )
  const secretMaterial = keySource ? state.secretMaterials[keySource.id] : undefined

  if (!secretMaterial || secretMaterial.kind !== 'seed') {
    throw new WalletRpcResourceUnavailableError(
      'No local-root seed key source is available.',
      undefined,
      WALLET_RPC_ERROR_REASONS.MISSING_LOCAL_ROOT_KEYRING,
    )
  }

  return secretMaterial.value
}

/**
 * The seed material of an account group's wallet: its key source's, or the local root's when the
 * group names none. Every account of the wallet derives from it by account index.
 */
export function getWalletSeedMaterial(state: KeyManagerState, keySourceId?: KeySourceId): string {
  return keySourceId === undefined
    ? getLocalRootSeedMaterial(state)
    : getSeedMaterialForKeySource(state, keySourceId)
}

/**
 * The BIP-39 English phrase of a wallet's seed material: a phrase (whitespace and case
 * normalized), or generated base64url entropy as the phrase it encodes. Every family derives the
 * wallet's accounts from this phrase.
 */
export function mnemonicFromSeedMaterial(seedMaterial: string): string {
  const phrase = seedMaterial.trim().replace(/\s+/gu, ' ').toLowerCase()

  if (!phrase) {
    throw new WalletRpcResourceUnavailableError(
      'Local root material is empty.',
      undefined,
      WALLET_RPC_ERROR_REASONS.INVALID_LOCAL_ROOT_MATERIAL,
    )
  }

  if (validateMnemonic(phrase, wordlist)) return phrase

  const entropy = decodeBase64UrlEntropy(seedMaterial.trim())

  if (!entropy) {
    throw new WalletRpcResourceUnavailableError(
      'Local root material must be a BIP-39 mnemonic or generated base64url entropy.',
      undefined,
      WALLET_RPC_ERROR_REASONS.INVALID_LOCAL_ROOT_MATERIAL,
    )
  }

  try {
    return entropyToMnemonic(entropy, wordlist)
  } catch {
    throw new WalletRpcResourceUnavailableError(
      'Local root entropy is not a BIP-39 entropy length.',
      undefined,
      WALLET_RPC_ERROR_REASONS.INCOMPATIBLE_LOCAL_ROOT_ENTROPY,
    )
  }
}

/** The BIP-39 phrase of an account group's wallet (`mnemonicFromSeedMaterial`). */
export function getWalletMnemonic(state: KeyManagerState, keySourceId?: KeySourceId): string {
  return mnemonicFromSeedMaterial(getWalletSeedMaterial(state, keySourceId))
}

function decodeBase64UrlEntropy(value: string): Uint8Array | null {
  try {
    const base64 = value.replaceAll('-', '+').replaceAll('_', '/')
    const paddedBase64 = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const bytes = base64ToBytes(paddedBase64)

    return bytes.length >= 16 ? bytes : null
  } catch {
    return null
  }
}

/** The seed material (phrase) of the wallet whose key source is `keySourceId`. */
export function getSeedMaterialForKeySource(
  state: KeyManagerState,
  keySourceId: KeySourceId,
): string {
  const secretMaterial = state.secretMaterials[keySourceId]

  if (!secretMaterial || (secretMaterial.kind !== 'seed' && secretMaterial.kind !== 'mnemonic')) {
    throw new WalletRpcResourceUnavailableError(
      'No seed key source is available for the selected account.',
      undefined,
      WALLET_RPC_ERROR_REASONS.MISSING_LOCAL_ROOT_KEYRING,
    )
  }

  return secretMaterial.value
}
