import { z } from 'zod'

import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import { accountGroupIdSchema } from '../key-manager/state/guards'
import { createSecureJsonStore } from '../vault/json-store/createSecureJsonStore'
import type { SecureJsonStore } from '../vault/json-store/SecureJsonStore'
import type { SecureVaultStorage } from '../vault/types'
import type { LightningCustody, LightningScope, NodeCredentials, NodeDerivation } from './contract'

export const LIGHTNING_NODES_STORAGE_KEY = 'lightning:nodes'

/** One account's node on one chain. Holds no node secret: it is derived when needed. */
export type LightningNodeRecord = {
  accountGroupId: AccountGroupId
  chainId: string
  /** v1: always `current`; a node being moved away from becomes `previous`. */
  role: 'current' | 'previous'
  provider: string
  custody: LightningCustody
  derivation: NodeDerivation
  /** `ProviderEndpoint.id` the credentials were issued by. */
  endpointId: string
  providerNodeId: string
  /** The Lightning node id, once the node was seen running. */
  lnNodeId: string | null
  credentials: NodeCredentials
  backup: { staticBackup: string; emergencyRecover: string | null; at: number } | null
  enabledAt: number
}

export type LightningNodesState = {
  version: 1
  nodes: LightningNodeRecord[]
}

const nodeRecordSchema = z.object({
  accountGroupId: accountGroupIdSchema,
  backup: z
    .object({ at: z.number(), emergencyRecover: z.string().nullable(), staticBackup: z.string() })
    .nullable(),
  chainId: z.string(),
  credentials: z.object({
    data: z.unknown(),
    expiresAt: z.number().nullable(),
    provider: z.string(),
  }),
  custody: z.enum(['service', 'self']),
  derivation: z.object({
    index: z.number().int().nonnegative(),
    scheme: z.literal('bip85'),
    words: z.union([z.literal(12), z.literal(24)]),
  }),
  enabledAt: z.number(),
  endpointId: z.string(),
  lnNodeId: z.string().nullable(),
  provider: z.string(),
  providerNodeId: z.string(),
  role: z.enum(['current', 'previous']),
})

const nodesStateSchema = z.object({ nodes: z.array(nodeRecordSchema), version: z.literal(1) })

export function createLightningNodesStore(
  storage: () => SecureVaultStorage,
): SecureJsonStore<LightningNodesState> {
  return createSecureJsonStore({
    key: LIGHTNING_NODES_STORAGE_KEY,
    // The schema checks the id prefixes but infers plain strings, and reads the required
    // `unknown` `data` as optional.
    parse: value => nodesStateSchema.parse(value) as LightningNodesState,
    storage,
  })
}

/** The vault item `lightning:nodes`. Reads and writes need an unlocked vault. */
export type LightningNodeRecords = {
  /** The scope's current node, if Lightning was enabled on this phone. */
  current: (scope: LightningScope) => Promise<LightningNodeRecord | null>
  /** Replaces the scope's current node. */
  put: (record: LightningNodeRecord) => Promise<void>
  /** Changes the scope's current node; a no-op without one. */
  update: (
    scope: LightningScope,
    change: (record: LightningNodeRecord) => LightningNodeRecord,
  ) => Promise<LightningNodeRecord | null>
  /** Removes every record of the account group. */
  removeAccount: (accountGroupId: AccountGroupId) => Promise<void>
}

const isCurrentOf = (scope: LightningScope) => (record: LightningNodeRecord) =>
  record.role === 'current' &&
  record.accountGroupId === scope.accountGroupId &&
  record.chainId === scope.chainId

export function createLightningNodeRecords(
  store: SecureJsonStore<LightningNodesState>,
): LightningNodeRecords {
  return {
    current: async scope => (await store.get())?.nodes.find(isCurrentOf(scope)) ?? null,

    async put(record) {
      const isReplaced = isCurrentOf(record)

      await store.update(state => ({
        nodes: [...(state?.nodes ?? []).filter(node => !isReplaced(node)), record],
        version: 1,
      }))
    },

    async update(scope, change) {
      const isScope = isCurrentOf(scope)
      let changed: LightningNodeRecord | null = null

      await store.update(state => ({
        nodes: (state?.nodes ?? []).map(node => {
          if (!isScope(node)) return node

          changed = change(node)

          return changed
        }),
        version: 1,
      }))

      return changed
    },

    async removeAccount(accountGroupId) {
      const state = await store.get()

      if (!state?.nodes.some(node => node.accountGroupId === accountGroupId)) return

      await store.update(current => ({
        nodes: (current?.nodes ?? []).filter(node => node.accountGroupId !== accountGroupId),
        version: 1,
      }))
    },
  }
}
