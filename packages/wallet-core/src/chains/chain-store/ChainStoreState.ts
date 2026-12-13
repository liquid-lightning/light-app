import { z } from 'zod'

import type { ChainGroupId, ChainId, ChainRecord } from '../ChainRecord'

export const CHAIN_STORE_VERSION = 1

export type ChainStoreState = {
  chains: Record<ChainId, ChainRecord>
  selectedChainIds: Record<ChainGroupId, ChainId>
  updatedAt: number
  version: typeof CHAIN_STORE_VERSION
}

const chainIdSchema = z.string().min(1)
const chainRecordSchema = z.object({
  chainGroupId: z.string().min(1),
  id: chainIdSchema,
  name: z.string().min(1),
  settings: z.record(z.string(), z.unknown()),
})

const chainStoreStateSchema = z.object({
  chains: z.record(chainIdSchema, chainRecordSchema),
  selectedChainIds: z.record(z.string().min(1), chainIdSchema),
  updatedAt: z.number(),
  version: z.literal(CHAIN_STORE_VERSION),
})

export function createEmptyChainStoreState(createdAt: number): ChainStoreState {
  return {
    chains: {},
    selectedChainIds: {},
    updatedAt: createdAt,
    version: CHAIN_STORE_VERSION,
  }
}

/** Version 1 is the first and current version, so it is the only one a stored record can have. */
export function migrateChainStoreState(value: unknown): unknown {
  const version =
    typeof value === 'object' && value !== null && 'version' in value ? value.version : undefined

  if (version !== CHAIN_STORE_VERSION) {
    throw new Error(`Unknown chain store version: ${String(version)}`)
  }

  return value
}

export function parseChainStoreState(value: unknown): ChainStoreState {
  const parsed = chainStoreStateSchema.safeParse(value)

  if (!parsed.success) {
    throw new Error('Wallet item does not match the chain store model.')
  }

  return parsed.data as ChainStoreState
}
