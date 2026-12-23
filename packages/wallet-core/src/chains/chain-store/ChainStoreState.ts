import { z } from 'zod'

import type { ChainId } from '../ChainRecord'
import { CHAIN_FAMILIES, type ChainFamily } from '../families'

export const CHAIN_STORE_VERSION = 1

/**
 * A user-added or edited network as stored. Its settings are checked against its family's
 * `chainSettingsSchema` where the chains service reads it.
 */
export type StoredChainRecord = {
  family: ChainFamily
  id: ChainId
  name: string
  settings: Record<string, unknown>
}

export type ChainStoreState = {
  chains: Record<ChainId, StoredChainRecord>
  /** The selected network of each family the person picked one for. */
  selectedChainIds: Partial<Record<ChainFamily, ChainId>>
  /** The test network each family last had selected, for the next switch to the test ones. */
  testChainIds: Partial<Record<ChainFamily, ChainId>>
  updatedAt: number
  version: typeof CHAIN_STORE_VERSION
}

const chainIdSchema = z.string().min(1)
const chainFamilySchema = z.enum(CHAIN_FAMILIES)
const chainRecordSchema = z.object({
  family: chainFamilySchema,
  id: chainIdSchema,
  name: z.string().min(1),
  settings: z.record(z.string(), z.unknown()),
})

const chainStoreStateSchema = z.object({
  chains: z.record(chainIdSchema, chainRecordSchema),
  selectedChainIds: z.partialRecord(chainFamilySchema, chainIdSchema),
  // Absent in a store written before the test networks were switched together.
  testChainIds: z.partialRecord(chainFamilySchema, chainIdSchema).default({}),
  updatedAt: z.number(),
  version: z.literal(CHAIN_STORE_VERSION),
})

export function createEmptyChainStoreState(createdAt: number): ChainStoreState {
  return {
    chains: {},
    selectedChainIds: {},
    testChainIds: {},
    updatedAt: createdAt,
    version: CHAIN_STORE_VERSION,
  }
}

export function parseChainStoreState(value: unknown): ChainStoreState {
  const parsed = chainStoreStateSchema.safeParse(value)

  if (!parsed.success) {
    throw new Error('Wallet item does not match the chain store model.')
  }

  return parsed.data
}
