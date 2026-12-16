import { z } from 'zod'

import type { AccountGroupId } from '../../../../accounts/account-registry/model/identifiers'
import { createSecureJsonStore } from '../../../../vault/json-store/createSecureJsonStore'
import type { SecureJsonStore } from '../../../../vault/json-store/SecureJsonStore'
import type { SecureVaultStorage } from '../../../../vault/types'
import type { BitcoinChainRecord } from '../../chains/BitcoinChainRecord'

/** One vault item per account group: `bitcoin:wallets:<account group id>`. */
export const BITCOIN_WALLETS_STORAGE_PREFIX = 'bitcoin:wallets:'

const bitcoinWalletsRecordSchema = z.object({
  /** Per chain: the BDK changeset (`BitcoinWallet.changesetJson()`) and the Esplora it came from. */
  wallets: z.record(z.string(), z.object({ changeset: z.string(), esploraUrl: z.string() })),
  version: z.literal(1),
})

type BitcoinWalletsRecord = z.infer<typeof bitcoinWalletsRecordSchema>

/**
 * The watch-only BDK wallets of every account group on every Bitcoin chain, in the vault: their
 * transactions, chain checkpoints and revealed addresses (no key). A wallet is kept with the
 * Esplora it was scanned through: all signets share one chain id, so after the chain's Esplora
 * changes the stored wallet may be another network's and is not loaded again. Reads and writes
 * need an unlocked vault.
 */
export type BitcoinWalletStore = {
  /** The changeset of the account group's wallet on `chain`; null when none was scanned through its Esplora. */
  load: (accountGroupId: AccountGroupId, chain: BitcoinChainRecord) => Promise<string | null>
  save: (
    accountGroupId: AccountGroupId,
    chain: BitcoinChainRecord,
    changeset: string,
  ) => Promise<void>
  /** Forgets every wallet of a removed account group. */
  removeAccount: (accountGroupId: AccountGroupId) => Promise<void>
}

export function createBitcoinWalletStore(storage: () => SecureVaultStorage): BitcoinWalletStore {
  // One store per item, kept so its writes stay queued one after another.
  const stores = new Map<AccountGroupId, SecureJsonStore<BitcoinWalletsRecord>>()

  const storeOf = (accountGroupId: AccountGroupId): SecureJsonStore<BitcoinWalletsRecord> => {
    let store = stores.get(accountGroupId)

    if (!store) {
      store = createSecureJsonStore({
        key: `${BITCOIN_WALLETS_STORAGE_PREFIX}${accountGroupId}`,
        parse: value => bitcoinWalletsRecordSchema.parse(value),
        storage,
      })
      stores.set(accountGroupId, store)
    }

    return store
  }

  return {
    async load(accountGroupId, chain) {
      const stored = (await storeOf(accountGroupId).get())?.wallets[chain.id]

      return stored?.esploraUrl === chain.settings.esploraUrl ? stored.changeset : null
    },
    async removeAccount(accountGroupId) {
      await storeOf(accountGroupId).delete()
      stores.delete(accountGroupId)
    },
    async save(accountGroupId, chain, changeset) {
      await storeOf(accountGroupId).update(record => ({
        version: 1,
        wallets: {
          ...record?.wallets,
          [chain.id]: { changeset, esploraUrl: chain.settings.esploraUrl },
        },
      }))
    },
  }
}
