import { type ZodType, z } from 'zod'

import type { ChainRecordOf } from '../../ChainRecord'
import {
  isBuiltInLiquidChainId,
  LIQUID_MAINNET_CHAIN_ID,
  LIQUID_TESTNET_CHAIN_ID,
  type LiquidChainId,
} from '../domain/LiquidChain'

export const LIQUID_FAMILY = 'liquid' as const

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
}

export type LiquidChainRecord = ChainRecordOf<typeof LIQUID_FAMILY> & {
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

const liquidNetworkKindSchema = z.enum([
  LIQUID_NETWORK_KINDS.MAINNET,
  LIQUID_NETWORK_KINDS.TESTNET,
  LIQUID_NETWORK_KINDS.REGTEST,
])

const liquidChainSettingsFields = {
  policyAsset: z.string().min(1).optional(),
  backend: liquidChainBackendSchema,
  explorerUrl: z.string().min(1).optional(),
}

/** A Liquid network's `settings`; one that names no network kind is a regtest. */
export const liquidChainSettingsSchema: ZodType<LiquidChainSettings> = z.object({
  ...liquidChainSettingsFields,
  network: liquidNetworkKindSchema.default(LIQUID_NETWORK_KINDS.REGTEST),
})

const liquidChainRecordSchema = z.object({
  family: z.literal(LIQUID_FAMILY),
  id: z.string().min(1),
  name: z.string().min(1),
  settings: z.object({ ...liquidChainSettingsFields, network: liquidNetworkKindSchema.optional() }),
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
