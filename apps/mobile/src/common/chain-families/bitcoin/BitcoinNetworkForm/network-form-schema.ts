import {
  BITCOIN_NETWORK_KINDS,
  type BitcoinChainRecord,
  type ChainDraftOf,
} from '@repo/wallet-core'
import type { TFunction } from 'i18next'
import { z } from 'zod'

import {
  backendUrlSchemaOf,
  explorerUrlSchemaOf,
  networkNameSchemaOf,
} from '@/common/chain-families/network-form/network-form-schema'

/** Every Bitcoin network kind, mainnet first. */
export const BITCOIN_NETWORK_KIND_ORDER = [
  BITCOIN_NETWORK_KINDS.MAINNET,
  BITCOIN_NETWORK_KINDS.SIGNET,
  BITCOIN_NETWORK_KINDS.TESTNET4,
  BITCOIN_NETWORK_KINDS.TESTNET,
  BITCOIN_NETWORK_KINDS.REGTEST,
] as const

/**
 * A network's Bitcoin settings. Editing keeps the record's own name and kind. Built with the
 * caller's `t`, so messages follow the current language.
 */
export function networkFormSchemaOf(t: TFunction, isEditing: boolean) {
  return z.object({
    name: networkNameSchemaOf(t, isEditing),
    network: z.enum(BITCOIN_NETWORK_KIND_ORDER),
    esploraUrl: backendUrlSchemaOf(t, t('Enter the Esplora URL.')),
    explorerUrl: explorerUrlSchemaOf(t),
  })
}

export type NetworkFormInput = z.input<ReturnType<typeof networkFormSchemaOf>>
export type NetworkFormOutput = z.output<ReturnType<typeof networkFormSchemaOf>>

/** The form's starting values: the record's own. */
export function networkFormDefaultsOf(
  chain: BitcoinChainRecord | ChainDraftOf<'bitcoin'>,
): NetworkFormInput {
  return {
    name: chain.name,
    network: chain.settings.network,
    esploraUrl: chain.settings.esploraUrl,
    explorerUrl: chain.settings.explorerUrl ?? '',
  }
}
