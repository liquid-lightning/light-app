import { BITCOIN_SIGNET_CHAIN_ID } from '@repo/wallet-rpc'
import { z } from 'zod'

import type { ChainId } from '../ChainRecord'
import { CHAIN_FAMILIES, type ChainFamily } from '../families'
import { LIQUID_TESTNET_CHAIN_ID } from '../liquid/domain/LiquidChain'
import { isTestChain } from '../mainChains'

export const CHAIN_STORE_VERSION = 2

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
  /** The main networks turned off; a network added to the wallet later shows until it is. */
  hiddenMainChainIds: ChainId[]
  /** Whether the wallet shows the test networks in place of the main ones. */
  isTest: boolean
  /** The test networks to show, kept while the main ones show; none: the built-in ones. */
  testChainIds: ChainId[]
  updatedAt: number
  version: typeof CHAIN_STORE_VERSION
}

const chainIdSchema = z.string().min(1)
const chainFamilySchema = z.enum(CHAIN_FAMILIES)
const chainsSchema = z.record(
  chainIdSchema,
  z.object({
    family: chainFamilySchema,
    id: chainIdSchema,
    name: z.string().min(1),
    settings: z.record(z.string(), z.unknown()),
  }),
)

const chainStoreStateSchema = z.object({
  chains: chainsSchema,
  // Absent in a store from before a main network could be turned off.
  hiddenMainChainIds: z.array(chainIdSchema).default([]),
  isTest: z.boolean(),
  testChainIds: z.array(chainIdSchema),
  updatedAt: z.number(),
  version: z.literal(CHAIN_STORE_VERSION),
})

// What a family showed on the test networks before the person picked one.
const FIRST_TEST_CHAIN_IDS: Record<ChainFamily, ChainId> = {
  bitcoin: BITCOIN_SIGNET_CHAIN_ID,
  liquid: LIQUID_TESTNET_CHAIN_ID,
}

/** Version 1 selected one network per family; the test ones it had stay the ones shown. */
const versionOneSchema = z
  .object({
    chains: chainsSchema,
    selectedChainIds: z.partialRecord(chainFamilySchema, chainIdSchema),
    testChainIds: z.partialRecord(chainFamilySchema, chainIdSchema).default({}),
    updatedAt: z.number(),
    version: z.literal(1),
  })
  .transform(({ chains, selectedChainIds, testChainIds, updatedAt }): ChainStoreState => ({
    chains,
    hiddenMainChainIds: [],
    isTest: Object.values(selectedChainIds).some(isTestChain),
    testChainIds: CHAIN_FAMILIES.map(family => {
      const first = FIRST_TEST_CHAIN_IDS[family]
      const picked = [selectedChainIds[family], testChainIds[family]].find(
        id => id !== undefined && isTestChain(id) && (id === first || chains[id] !== undefined),
      )

      return picked ?? first
    }),
    updatedAt,
    version: CHAIN_STORE_VERSION,
  }))

export function createEmptyChainStoreState(createdAt: number): ChainStoreState {
  return {
    chains: {},
    hiddenMainChainIds: [],
    isTest: false,
    testChainIds: [],
    updatedAt: createdAt,
    version: CHAIN_STORE_VERSION,
  }
}

export function parseChainStoreState(value: unknown): ChainStoreState {
  const parsed = z.union([chainStoreStateSchema, versionOneSchema]).safeParse(value)

  if (!parsed.success) {
    throw new Error('Wallet item does not match the chain store model.')
  }

  return parsed.data
}
