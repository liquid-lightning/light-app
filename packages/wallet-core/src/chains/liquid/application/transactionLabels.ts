import { z } from 'zod'

import { createSecureJsonStore } from '../../../vault/json-store/createSecureJsonStore'
import type { SecureJsonStore } from '../../../vault/json-store/SecureJsonStore'
import type { SecureVaultStorage } from '../../../vault/types'
import type { TransactionNote } from './signedHold'

export const TRANSACTION_LABELS_STORAGE_KEY = 'liquid:transaction-labels'

const transactionLabelsRecordSchema = z.object({
  labels: z.record(z.string(), z.object({ action: z.string(), origin: z.string() })),
  version: z.literal(1),
})

/** Notes on transactions this wallet sent for a dapp, keyed by txid. */
export type TransactionLabelsRecord = {
  labels: Record<string, TransactionNote>
  version: 1
}

export type TransactionLabels = {
  read: () => Promise<Record<string, TransactionNote>>
  record: (txid: string, note: TransactionNote) => Promise<void>
}

export function createTransactionLabelsStore(
  storage: () => SecureVaultStorage,
): SecureJsonStore<TransactionLabelsRecord> {
  return createSecureJsonStore({
    key: TRANSACTION_LABELS_STORAGE_KEY,
    migrate: value => {
      const version = (value as { version?: unknown } | null)?.version

      if (version !== 1) throw new Error(`Unknown transaction labels version: ${String(version)}`)

      return value
    },
    parse: value => transactionLabelsRecordSchema.parse(value),
    storage,
  })
}

export function createTransactionLabels(
  store: SecureJsonStore<TransactionLabelsRecord>,
): TransactionLabels {
  return {
    read: async () => (await store.get())?.labels ?? {},
    record: async (txid, { action, origin }) => {
      await store.update(record => ({
        labels: { ...record?.labels, [txid]: { action, origin } },
        version: 1,
      }))
    },
  }
}
