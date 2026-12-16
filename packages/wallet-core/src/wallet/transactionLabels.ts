import { z } from 'zod'

import type { ChainId } from '../chains/ChainRecord'
import { createSecureJsonStore } from '../vault/json-store/createSecureJsonStore'
import type { SecureVaultStorage } from '../vault/types'
import type { ActivityPage, TransactionNote } from './types'

export const TRANSACTION_LABELS_STORAGE_KEY = 'transaction-labels'

const noteSchema = z.object({ action: z.string(), origin: z.string() })
const transactionLabelsRecordSchema = z.object({
  labels: z.record(z.string(), z.record(z.string(), noteSchema)),
  version: z.literal(1),
})

/** Notes on transactions this wallet made for a dapp or a wallet feature, per chain and txid. */
type TransactionLabelsRecord = z.infer<typeof transactionLabelsRecordSchema>

export type TransactionLabels = {
  record: (chainId: ChainId, txid: string, note: TransactionNote) => Promise<void>
  /** `page` with each of its transactions' label, where one was recorded on `chainId`. */
  labelPage: (chainId: ChainId, page: ActivityPage) => Promise<ActivityPage>
}

export function createTransactionLabels(storage: () => SecureVaultStorage): TransactionLabels {
  const store = createSecureJsonStore<TransactionLabelsRecord>({
    key: TRANSACTION_LABELS_STORAGE_KEY,
    parse: value => transactionLabelsRecordSchema.parse(value),
    storage,
  })

  return {
    async labelPage(chainId, page) {
      const labels = (await store.get())?.labels[chainId] ?? {}

      return {
        ...page,
        items: page.items.map(item =>
          labels[item.txid] === undefined ? item : { ...item, label: labels[item.txid] },
        ),
      }
    },
    record: async (chainId, txid, { action, origin }) => {
      await store.update(record => ({
        labels: {
          ...record?.labels,
          [chainId]: { ...record?.labels[chainId], [txid]: { action, origin } },
        },
        version: 1,
      }))
    },
  }
}
