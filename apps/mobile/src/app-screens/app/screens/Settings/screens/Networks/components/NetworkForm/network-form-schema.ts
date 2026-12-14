import {
  LIQUID_CHAIN_BACKENDS,
  LIQUID_NETWORK_KINDS,
  type LiquidChainRecord,
} from '@repo/wallet-core'
import type { TFunction } from 'i18next'
import { z } from 'zod'

export const MAX_NETWORK_NAME_LENGTH = 40

// The core keeps any non-empty string; a backend or explorer is only reachable over http(s).
// A pattern rather than `URL`: React Native's `URL` does not implement `protocol`.
const HTTP_URL_PATTERN = /^https?:\/\/[^\s/?#]+(?:[/?#]\S*)?$/iu
const ASSET_ID_PATTERN = /^[0-9a-f]{64}$/iu
const INTEGER_PATTERN = /^\d+$/u

/** Text that may stay empty: empty is unset, anything else is a whole number in range. */
function optionalIntegerSchema(min: number, max: number, message: () => string) {
  return z
    .string()
    .trim()
    .transform((text, ctx) => {
      if (text === '') return undefined

      const value = Number(text)

      if (!INTEGER_PATTERN.test(text) || value < min || value > max) {
        ctx.addIssue({ code: 'custom', message: message() })

        return z.NEVER
      }

      return value
    })
}

/**
 * A network's Liquid settings. Editing keeps the record's own name and kind. Built with the
 * caller's `t`, so messages follow the current language.
 */
export function networkFormSchemaOf(t: TFunction) {
  return z.object({
    name: z.string(),
    network: z.enum([
      LIQUID_NETWORK_KINDS.MAINNET,
      LIQUID_NETWORK_KINDS.TESTNET,
      LIQUID_NETWORK_KINDS.REGTEST,
    ]),
    // Empty means the default regtest asset.
    policyAsset: z
      .string()
      .trim()
      .transform((text, ctx) => {
        if (text === '') return undefined
        if (!ASSET_ID_PATTERN.test(text)) {
          ctx.addIssue({ code: 'custom', message: t('Enter a 64-character hex asset ID.') })

          return z.NEVER
        }

        return text.toLowerCase()
      }),
    backend: z.enum([LIQUID_CHAIN_BACKENDS.ESPLORA, LIQUID_CHAIN_BACKENDS.WATERFALLS]),
    backendUrl: z
      .string()
      .trim()
      .min(1, { error: () => t('Enter the backend URL.') })
      .regex(HTTP_URL_PATTERN, {
        error: () => t('Enter a URL starting with http:// or https://.'),
      }),
    headers: z.array(
      z.object({
        name: z
          .string()
          .trim()
          .min(1, { error: () => t('Enter a header name.') }),
        value: z.string(),
      }),
    ),
    utxoOnly: z.boolean(),
    timeout: optionalIntegerSchema(0, 255, () => t('Enter a whole number from 0 to 255.')),
    concurrency: optionalIntegerSchema(1, 1000, () => t('Enter a whole number from 1 to 1000.')),
    explorerUrl: z
      .string()
      .trim()
      .transform((text, ctx) => {
        if (text === '') return undefined
        if (!HTTP_URL_PATTERN.test(text)) {
          ctx.addIssue({
            code: 'custom',
            message: t('Enter a URL starting with http:// or https://.'),
          })

          return z.NEVER
        }

        return text
      }),
  })
}

/** Adding a network also names it. */
export function addNetworkFormSchemaOf(t: TFunction) {
  return networkFormSchemaOf(t).extend({
    name: z
      .string()
      .trim()
      .min(1, { error: () => t('Enter a network name.') })
      .max(MAX_NETWORK_NAME_LENGTH, { error: () => t('The name is too long.') }),
  })
}

export type NetworkFormInput = z.input<ReturnType<typeof networkFormSchemaOf>>
export type NetworkFormOutput = z.output<ReturnType<typeof networkFormSchemaOf>>

/** The form's starting values: the record's own, numbers as the text they are edited as. */
export function networkFormDefaultsOf(chain: Omit<LiquidChainRecord, 'id'>): NetworkFormInput {
  const { settings } = chain
  const { backend } = settings

  return {
    name: chain.name,
    network: settings.network,
    policyAsset: settings.policyAsset ?? '',
    backend: backend.waterfalls ? LIQUID_CHAIN_BACKENDS.WATERFALLS : LIQUID_CHAIN_BACKENDS.ESPLORA,
    backendUrl: backend.url,
    headers: backend.headers?.map(header => ({ name: header.name, value: header.value })) ?? [],
    utxoOnly: backend.utxoOnly === true,
    timeout: backend.timeout?.toString() ?? '',
    concurrency: backend.concurrency?.toString() ?? '',
    explorerUrl: settings.explorerUrl ?? '',
  }
}
