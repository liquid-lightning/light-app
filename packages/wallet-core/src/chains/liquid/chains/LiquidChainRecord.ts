import { z } from 'zod'

import type { ChainRecord } from '../../ChainRecord'
import {
  isBuiltInLiquidChainId,
  LIQUID_MAINNET_CHAIN_ID,
  LIQUID_TESTNET_CHAIN_ID,
  type LiquidChainId,
} from '../domain/LiquidChain'
import { type EmberEndpointData, emberEndpointDataSchema } from '../lightning/ember/emberTypes'

export const LIQUID_CHAIN_GROUP_ID = 'liquid'

export const LIQUID_CHAIN_BACKENDS = {
  ESPLORA: 'esplora',
  WATERFALLS: 'waterfalls',
} as const

export const LIQUID_NETWORK_KINDS = {
  MAINNET: 'mainnet',
  TESTNET: 'testnet',
  REGTEST: 'regtest',
} as const

export type LiquidNetworkKind = (typeof LIQUID_NETWORK_KINDS)[keyof typeof LIQUID_NETWORK_KINDS]

export type LiquidHttpHeader = { name: string; value: string }

export type LiquidChainBackend = {
  url: string
  waterfalls?: boolean
  utxoOnly?: boolean
  headers?: LiquidHttpHeader[]
  timeout?: number
  concurrency?: number
}

export type LiquidChainSettings = {
  network: LiquidNetworkKind
  policyAsset?: string
  backend: LiquidChainBackend
  explorerUrl?: string
  /**
   * The Lightning service of a user-added network: its gRPC URL, CA and app identity (plan T3).
   * Built-in networks get theirs from the app (`createWalletCore`'s `lightning.endpoints`).
   */
  lightning?: EmberEndpointData
}

export type LiquidChainRecord = ChainRecord<LiquidChainSettings> & {
  chainGroupId: typeof LIQUID_CHAIN_GROUP_ID
  id: LiquidChainId
}

const liquidHttpHeaderSchema = z.object({
  name: z.string(),
  value: z.string(),
})

const liquidChainBackendSchema = z.object({
  url: z.string().min(1),
  waterfalls: z.boolean().optional(),
  utxoOnly: z.boolean().optional(),
  headers: z.array(liquidHttpHeaderSchema).optional(),
  timeout: z.number().int().min(0).max(255).optional(),
  concurrency: z.number().int().min(1).optional(),
})

const liquidChainRecordSchema = z.object({
  chainGroupId: z.literal(LIQUID_CHAIN_GROUP_ID),
  id: z.string().min(1),
  name: z.string().min(1),
  settings: z.object({
    network: z
      .enum([
        LIQUID_NETWORK_KINDS.MAINNET,
        LIQUID_NETWORK_KINDS.TESTNET,
        LIQUID_NETWORK_KINDS.REGTEST,
      ])
      .optional(),
    policyAsset: z.string().min(1).optional(),
    backend: liquidChainBackendSchema,
    explorerUrl: z.string().min(1).optional(),
    lightning: emberEndpointDataSchema.optional(),
  }),
})

function resolveLiquidNetworkKind(
  chainId: string,
  persisted: LiquidNetworkKind | undefined,
): LiquidNetworkKind {
  if (chainId === LIQUID_MAINNET_CHAIN_ID) return LIQUID_NETWORK_KINDS.MAINNET
  if (chainId === LIQUID_TESTNET_CHAIN_ID) return LIQUID_NETWORK_KINDS.TESTNET
  return persisted ?? LIQUID_NETWORK_KINDS.REGTEST
}

export function parseLiquidChainRecord(value: unknown): LiquidChainRecord {
  const parsed = liquidChainRecordSchema.safeParse(value)

  if (!parsed.success) {
    throw new Error('Wallet item does not match the Jetty Wallet Liquid chain model.')
  }

  const { settings } = parsed.data

  return {
    ...parsed.data,
    settings: {
      ...settings,
      network: resolveLiquidNetworkKind(parsed.data.id, settings.network),
    },
  } as LiquidChainRecord
}

/**
 * A user-added Liquid network before it is added: everything but the id, which `addChain` reads
 * from its backend. Throws like `parseLiquidChainRecord`.
 */
export function parseLiquidChainDraft(value: unknown): Omit<LiquidChainRecord, 'id'> {
  const parsed = liquidChainRecordSchema.omit({ id: true }).safeParse(value)

  if (!parsed.success) {
    throw new Error('Wallet item does not match the Jetty Wallet Liquid chain model.')
  }

  const { settings } = parsed.data

  return {
    ...parsed.data,
    settings: { ...settings, network: settings.network ?? LIQUID_NETWORK_KINDS.REGTEST },
  } as Omit<LiquidChainRecord, 'id'>
}

/** The backend settings of a Liquid chain record's `settings`; null when they are not valid. */
export function parseLiquidChainBackend(settings: unknown): LiquidChainBackend | null {
  const parsed = z.object({ backend: liquidChainBackendSchema }).safeParse(settings)

  return parsed.success ? parsed.data.backend : null
}

/** A custom network carries its type, so its name alone never passes for another network. */
export function liquidChainLabel(chain: LiquidChainRecord): string {
  return isBuiltInLiquidChainId(chain.id) ? chain.name : `${chain.name} · ${chain.settings.network}`
}
