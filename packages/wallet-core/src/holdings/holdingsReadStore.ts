import { z } from 'zod'

import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { ChainFamily, ChainFamilyModels } from '../chains/families'
import type {
  PersistedPortfolioSnapshot,
  PortfolioSnapshotStore,
} from '../portfolio/portfolioSnapshotStore'
import type { Logger } from '../ports'
import type { SecureVaultStorage } from '../vault/types'
import type { WalletScope } from '../wallet/types'
import type { SourcePosition } from './holdingsSource'

/** One vault item per account group: `holdings:<account group id>`. */
export const HOLDINGS_STORAGE_PREFIX = 'holdings:'

/** The Lightning source's last ready read, of the node it was read from. */
export type PersistedLightningRead = {
  /** The provider's id of the node: a read of another node is not shown. */
  nodeId: string
  positions: SourcePosition<'lightning'>[]
  syncedAt: number
}

const assetDetailsSchemas = {
  bitcoin: z.record(z.string(), z.never()),
  liquid: z.object({
    isNative: z.boolean(),
    issuerDomain: z.string().nullable(),
    verified: z.boolean(),
  }),
} satisfies { [F in ChainFamily]: z.ZodType<ChainFamilyModels[F]['assetDetails']> }

const portfolioAssetBase = {
  amount: z.string(),
  assetId: z.string(),
  decimals: z.number().int(),
  isNative: z.boolean(),
  name: z.string(),
  symbol: z.string(),
}

const onchainReadSchema: z.ZodType<PersistedPortfolioSnapshot> = z.object({
  data: z.object({
    assets: z.array(
      z.discriminatedUnion('family', [
        z.object({
          ...portfolioAssetBase,
          details: assetDetailsSchemas.liquid,
          family: z.literal('liquid'),
        }),
        z.object({
          ...portfolioAssetBase,
          details: assetDetailsSchemas.bitcoin,
          family: z.literal('bitcoin'),
        }),
      ]),
    ),
  }),
  syncedAt: z.number(),
})

const msat = z.string()

const lightningReadSchema: z.ZodType<PersistedLightningRead> = z.object({
  nodeId: z.string(),
  positions: z.array(
    z.object({
      asset: z
        .object({
          decimals: z.number().int(),
          isNative: z.boolean(),
          name: z.string(),
          symbol: z.string(),
        })
        .nullable(),
      assetId: z.string(),
      isEmpty: z.boolean(),
      position: z.object({
        amount: z.string(),
        amounts: z.object({
          canReceive: msat,
          canSend: msat,
          inChannels: msat,
          moving: msat,
          onNode: msat,
          onNodeConfirmed: msat,
        }),
        custody: z.enum(['service', 'self']),
        hasChannel: z.boolean(),
        price: z.object({ ratePpm: z.string(), worth: msat }).nullable(),
        source: z.literal('lightning'),
      }),
    }),
  ),
  syncedAt: z.number(),
})

const holdingsRecordSchema = z.object({
  /** Per chain id: each source's last ready read there. */
  chains: z.record(
    z.string(),
    z.object({ lightning: lightningReadSchema.optional(), onchain: onchainReadSchema.optional() }),
  ),
  version: z.literal(1),
})

type HoldingsRecord = z.infer<typeof holdingsRecordSchema>

type ChainReads = HoldingsRecord['chains'][string]

/**
 * Each source's last ready read of every account group on every chain, in the vault, so a read
 * after the unlock shows them at once while the fresh one runs. A cache: an item that cannot be
 * read counts as absent and is replaced by the next write. Nothing is read or written while
 * locked.
 */
export type HoldingsReadStore = {
  /**
   * The on-chain reads, as the portfolio keeps its snapshots. Its `removeForAccountGroup` is
   * `removeAccount`: the account's whole item goes.
   */
  onchain: PortfolioSnapshotStore
  lightning: {
    /** The scope's last Lightning read; null when none or unreadable. */
    load: (scope: WalletScope) => Promise<PersistedLightningRead | null>
    save: (scope: WalletScope, read: PersistedLightningRead) => Promise<void>
    /** Forgets the scope's Lightning read (Lightning disabled there). */
    remove: (scope: WalletScope) => Promise<void>
  }
  /** How many assets the account held some of in the scope's last reads; reads nothing anew. */
  countHeld: (scope: WalletScope) => Promise<number>
  /** Forgets every read of a removed account group. */
  removeAccount: (accountGroupId: AccountGroupId) => Promise<void>
}

export type HoldingsReadStoreDependencies = {
  /**
   * Whether the account group is in the account model; false while locked. A removed one is out
   * of it before its item is deleted, so a read landing after that writes nothing back.
   */
  hasAccountGroup: (accountGroupId: AccountGroupId) => boolean
  isUnlocked: () => boolean
  logger: Logger
  storage: () => SecureVaultStorage
}

export function createHoldingsReadStore({
  hasAccountGroup,
  isUnlocked,
  logger,
  storage,
}: HoldingsReadStoreDependencies): HoldingsReadStore {
  const log = logger.child({ module: 'holdings-store' })

  /** The stored item, null when absent or not one this version wrote: a cache starts over. */
  const decode = (raw: string | null): HoldingsRecord | null => {
    if (raw === null) return null

    try {
      return holdingsRecordSchema.parse(JSON.parse(raw))
    } catch (error) {
      log.warn('The last holdings are unreadable; reading afresh', { error })

      return null
    }
  }

  /** The item, null when absent or unreadable: a cache never fails the read it speeds up. */
  const recordOf = async (accountGroupId: AccountGroupId): Promise<HoldingsRecord | null> => {
    if (!isUnlocked()) return null

    try {
      return decode(await storage().getItem(`${HOLDINGS_STORAGE_PREFIX}${accountGroupId}`))
    } catch (error) {
      log.warn('The last holdings failed to decrypt; reading afresh', { error })

      return null
    }
  }

  const load = async <S extends keyof ChainReads>(
    { accountGroupId, chainId }: WalletScope,
    source: S,
  ): Promise<NonNullable<ChainReads[S]> | null> =>
    (await recordOf(accountGroupId))?.chains[chainId]?.[source] ?? null

  const write = async (
    { accountGroupId, chainId }: WalletScope,
    change: (reads: ChainReads) => ChainReads,
  ): Promise<void> => {
    // Checked as the write is queued: the removal's delete is queued after it, if at all.
    if (!hasAccountGroup(accountGroupId)) return

    const key = `${HOLDINGS_STORAGE_PREFIX}${accountGroupId}`
    // The vault runs one write of a key at a time, each over the last one's result.
    const update = (raw: string | null): string => {
      const record = decode(raw)

      return JSON.stringify({
        chains: { ...record?.chains, [chainId]: change(record?.chains[chainId] ?? {}) },
        version: 1,
      } satisfies HoldingsRecord)
    }

    try {
      await storage().updateItem(key, update)
    } catch (error) {
      log.warn('Keeping the last holdings failed; replacing them', { error })

      // An item that fails to decrypt starts over; a lock meanwhile fails this write too.
      try {
        await storage().deleteItem(key)

        if (hasAccountGroup(accountGroupId)) await storage().updateItem(key, update)
      } catch (cause) {
        log.warn('Keeping the last holdings failed', { error: cause })
      }
    }
  }

  const removeAccount = async (accountGroupId: AccountGroupId): Promise<void> => {
    await storage().deleteItem(`${HOLDINGS_STORAGE_PREFIX}${accountGroupId}`)
  }

  return {
    async countHeld({ accountGroupId, chainId }) {
      const reads = (await recordOf(accountGroupId))?.chains[chainId]
      const held = [
        ...(reads?.onchain?.data.assets ?? []).filter(({ amount }) => BigInt(amount) > 0n),
        ...(reads?.lightning?.positions ?? []).filter(({ isEmpty }) => !isEmpty),
      ]

      return new Set(held.map(({ assetId }) => assetId)).size
    },
    lightning: {
      load: scope => load(scope, 'lightning'),
      async remove(scope) {
        if (!(await load(scope, 'lightning'))) return

        await write(scope, ({ lightning: _, ...reads }) => reads)
      },
      save: (scope, read) => write(scope, reads => ({ ...reads, lightning: read })),
    },
    onchain: {
      load: scope => load(scope, 'onchain'),
      removeForAccountGroup: removeAccount,
      save: (scope, snapshot) => write(scope, reads => ({ ...reads, onchain: snapshot })),
    },
    removeAccount,
  }
}
