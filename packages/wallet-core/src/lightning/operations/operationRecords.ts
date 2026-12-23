import { z } from 'zod'

import type { AccountGroupId } from '../../accounts/account-registry/model/identifiers'
import { accountGroupIdSchema } from '../../key-manager/state/guards'
import { createSecureJsonStore } from '../../vault/json-store/createSecureJsonStore'
import type { SecureJsonStore } from '../../vault/json-store/SecureJsonStore'
import type { SecureVaultStorage } from '../../vault/types'
import type { LightningOperation, LightningOperationStep, LightningScope } from '../contract'
import type { LightningErrorCode } from '../errors'

export const LIGHTNING_OPERATIONS_STORAGE_KEY = 'lightning:operations'

/**
 * Kept before a step's money call, so the step never pays twice: after a restart or a lost
 * answer the call is looked up by it, never made again while it may have gone out.
 */
export type StepAttempt = {
  /** Unix ms of the hand-over. */
  at: number
  /** A wallet send, signed: broadcasting it again is the same payment. Null for a node's call. */
  signed: { hex: string; txid: string } | null
  /** Where a node's send goes: a fresh address, so an output to it is this step's. */
  address: string | null
  /** What the node already had (transactions, or channels for an opening). */
  before: string[]
}

export type OperationStepRecord = LightningOperationStep & {
  /** The move takes everything there is; `amount` is then the estimate shown. */
  takesAll: boolean
  attempt: StepAttempt | null
}

/** An operation as the vault keeps it. */
export type OperationRecord = Omit<LightningOperation, 'steps'> &
  LightningScope & {
    /** The provider's id of the node it runs on; a node created anew knows nothing of it. */
    providerNodeId: string
    steps: OperationStepRecord[]
  }

export type LightningOperationsState = { version: 1; operations: OperationRecord[] }

const ERROR_CODES = [
  'credentials',
  'invalid-request',
  'invalid-state',
  'not-available',
  'not-enabled',
  'not-found',
  'payment-failed',
  'provider',
  'service-full',
  'transport',
  'unavailable',
  'wrong-network',
] as const satisfies readonly LightningErrorCode[]

const stepSchema = z.object({
  amount: z.string().nullable(),
  assetId: z.string(),
  attempt: z
    .object({
      address: z.string().nullable(),
      at: z.number(),
      before: z.array(z.string()),
      signed: z.object({ hex: z.string(), txid: z.string() }).nullable(),
    })
    .nullable(),
  fee: z.string().nullable(),
  from: z.enum(['node', 'wallet']).nullable(),
  kind: z.enum(['top-up', 'fee-balance', 'open', 'close', 'withdraw']),
  status: z.enum(['waiting', 'sent', 'done', 'failed']),
  takesAll: z.boolean(),
  txid: z.string().nullable(),
})

const operationSchema = z.object({
  accountGroupId: accountGroupIdSchema,
  amount: z.string(),
  assetId: z.string(),
  chainId: z.string(),
  channelId: z.string().nullable(),
  createdAt: z.number(),
  id: z.string(),
  kind: z.enum(['open-channel', 'close-channel', 'top-up', 'withdraw', 'fee-balance']),
  providerNodeId: z.string(),
  status: z.enum(['running', 'stopped', 'done']),
  steps: z.array(stepSchema),
  stopCode: z.enum(ERROR_CODES).nullable(),
  updatedAt: z.number(),
})

const operationsStateSchema = z.object({
  operations: z.array(operationSchema),
  version: z.literal(1),
})

export function createLightningOperationsStore(
  storage: () => SecureVaultStorage,
): SecureJsonStore<LightningOperationsState> {
  return createSecureJsonStore({
    key: LIGHTNING_OPERATIONS_STORAGE_KEY,
    // The schema checks the id prefixes but infers plain strings.
    parse: value => operationsStateSchema.parse(value) as LightningOperationsState,
    storage,
  })
}

/** The vault item `lightning:operations`. Reads and writes need an unlocked vault. */
export type LightningOperationRecords = {
  all: () => Promise<OperationRecord[]>
  find: (id: string) => Promise<OperationRecord | null>
  /** Adds the operation, or replaces the one with its id. */
  put: (record: OperationRecord) => Promise<void>
  remove: (id: string) => Promise<void>
  removeAccount: (accountGroupId: AccountGroupId) => Promise<void>
}

export function createLightningOperationRecords(
  store: SecureJsonStore<LightningOperationsState>,
): LightningOperationRecords {
  const all = async () => (await store.get())?.operations ?? []
  const keep = async (isKept: (record: OperationRecord) => boolean): Promise<void> => {
    if ((await all()).every(isKept)) return

    await store.update(state => ({
      operations: (state?.operations ?? []).filter(isKept),
      version: 1,
    }))
  }

  return {
    all,
    find: async id => (await all()).find(record => record.id === id) ?? null,
    put: async record => {
      await store.update(state => ({
        operations: [...(state?.operations ?? []).filter(({ id }) => id !== record.id), record],
        version: 1,
      }))
    },
    remove: id => keep(record => record.id !== id),
    removeAccount: accountGroupId => keep(record => record.accountGroupId !== accountGroupId),
  }
}
