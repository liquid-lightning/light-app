import type { AccountGroupId } from '../../accounts/account-registry/model/identifiers'
import { isLiveChannel } from '../../lightning/channels'
import type {
  LightningAsset,
  LightningBalances,
  LightningChannels,
  LightningScope,
  LightningStatus,
} from '../../lightning/contract'
import type { LightningService } from '../../lightning/createLightningService'
import { MSAT_PER_BASE_UNIT } from '../../lightning/msat'
import type { Clock, Logger, WalletEvents } from '../../ports'
import type { AssetId, WalletScope } from '../../wallet/types'
import type { HoldingsReadStore } from '../holdingsReadStore'
import type {
  HoldingsScope,
  HoldingsSourceAdapter,
  SourcePosition,
  SourceRead,
} from '../holdingsSource'

export type LightningHoldingsSourceDependencies = {
  clock: Clock
  /** `lightningChanged` marks the scope's read stale. */
  events: Pick<WalletEvents, 'on'>
  logger: Logger
  lightning: Pick<LightningService, 'assets' | 'balances' | 'status'> & {
    advanced: Pick<LightningService['advanced'], 'channels'>
  }
  /** The scope's Lightning when the account enabled it there, else null; reads nothing remote. */
  enabledChain: (
    scope: LightningScope,
  ) => Promise<{ nativeAssetId: AssetId; nodeId: string } | null>
  /** Each scope's last ready read, kept through a lock and a restart. */
  lastReads: HoldingsReadStore['lightning']
}

// light-app refreshes what the visible screen shows every 30 s (`Components.kt:106`).
const REFRESH_MS = 30_000
// light-app polls a node coming up every 1.5 s, for at most 90 s (`WalletRepository.kt:405`).
const COMING_UP_REFRESH_MS = 1_500
const COMING_UP_MAX_MS = 90_000
// As the portfolio sync: a read that failed is tried again a few seconds later.
const RETRY_AFTER_FAILURE_MS = 5_000

const LOADING: SourceRead<'lightning'> = { positions: [], state: { state: 'loading' } }

type Entry = {
  /** The provider's id of the node read. */
  nodeId: string
  /** The last read that landed, or the one kept from before the unlock. */
  read: SourceRead<'lightning'>
  /** The node was not running at the last read: the ready read shown predates it. */
  awaitingNode: boolean
  inFlight: Promise<void> | null
  /** When the read turns stale (Unix ms). */
  staleAt: number
  /** The node's data changed while a read was in flight: what lands may predate the change. */
  changedDuringRead: boolean
}

type Landed = { read: SourceRead<'lightning'>; staleAfter: number }

const keyOf = ({ accountGroupId, chainId }: WalletScope) => `${accountGroupId}::${chainId}`

const PPM = 1_000_000n

/**
 * The node's amounts per asset: the native asset first and always, as light-app's pager
 * (`MainTab.kt:296`), then every other asset in the provider's order. Each counts everything the
 * node holds of it: in channels, moving, and on-chain on the node.
 */
function positionsOf(
  nativeAssetId: AssetId,
  custody: Extract<LightningStatus, { state: 'on' }>['custody'],
  providerAssets: readonly LightningAsset[],
  balances: LightningBalances,
  channels: LightningChannels,
): SourcePosition<'lightning'>[] {
  // A node holding none of the native asset may not list it.
  const native = balances.assets.find(row => row.assetId === nativeAssetId) ?? {
    assetId: nativeAssetId,
    canReceive: '0',
    canSend: '0',
    inChannels: '0',
    moving: '0',
    onNode: '0',
    onNodeConfirmed: '0',
  }
  const rows = [native, ...balances.assets.filter(row => row.assetId !== nativeAssetId)]

  return rows.map(({ assetId, ...amounts }) => {
    const msat = BigInt(amounts.inChannels) + BigInt(amounts.moving) + BigInt(amounts.onNode)
    const provided = providerAssets.find(asset => asset.assetId === assetId)
    // light-app prices an asset only in the native asset (`MainTab.kt:340`).
    const rate =
      assetId !== nativeAssetId && provided?.price?.fromAssetId === nativeAssetId
        ? provided.price.ratePpm
        : null

    return {
      asset: provided
        ? {
            decimals: provided.precision,
            isNative: assetId === nativeAssetId,
            name: provided.name,
            symbol: provided.symbol,
          }
        : null,
      assetId,
      isEmpty: msat === 0n,
      position: {
        amount: (msat / MSAT_PER_BASE_UNIT).toString(),
        amounts,
        custody,
        hasChannel: channels.open.some(
          channel => channel.assetId === assetId && isLiveChannel(channel),
        ),
        price:
          rate === null ? null : { ratePpm: rate, worth: ((msat * BigInt(rate)) / PPM).toString() },
        source: 'lightning',
      },
    }
  })
}

/**
 * The account's Lightning node on chains where the account enabled Lightning, over the Lightning
 * service. A read wakes the node, as showing Lightning in the foreground does, and reads its
 * amounts only once it runs; until then the source is loading. A failed node is an error.
 */
export function createLightningHoldingsSource({
  clock,
  enabledChain,
  events,
  lastReads,
  lightning,
  logger,
}: LightningHoldingsSourceDependencies): HoldingsSourceAdapter<'lightning'> & {
  clear: () => void
  purgeAccount: (accountGroupId: AccountGroupId) => void
} {
  const log = logger.child({ module: 'holdings-lightning' })
  const entries = new Map<string, Entry>()
  // Scopes found without Lightning since the unlock.
  const disabledKeys = new Set<string>()
  const listeners = new Set<(scope: WalletScope) => void>()

  const notify = (scope: WalletScope) => {
    for (const listener of listeners) listener(scope)
  }

  /** Starting or waking for less than light-app's 90 s wait, or connecting. */
  const isComingUp = (status: LightningStatus) =>
    status.state === 'connecting' ||
    ((status.state === 'starting' || status.state === 'waking') &&
      clock.now() - status.since < COMING_UP_MAX_MS)

  const readNode = async (scope: LightningScope, nativeAssetId: AssetId): Promise<Landed> => {
    const status = await lightning.status(scope, 'active')

    if (status.state === 'failed') {
      return {
        read: { positions: [], state: { error: status.code, state: 'error' } },
        staleAfter: REFRESH_MS,
      }
    }

    if (status.state !== 'on') {
      return { read: LOADING, staleAfter: isComingUp(status) ? COMING_UP_REFRESH_MS : REFRESH_MS }
    }

    const [providerAssets, balances, channels] = await Promise.all([
      lightning.assets(scope),
      lightning.balances(scope),
      lightning.advanced.channels(scope),
    ])

    return {
      read: {
        positions: positionsOf(nativeAssetId, status.custody, providerAssets, balances, channels),
        state: { isRefreshing: false, state: 'ready', syncedAt: clock.now() },
      },
      staleAfter: REFRESH_MS,
    }
  }

  /** Reads the node, or joins the read in flight; resolves once it landed. */
  const run = (scope: LightningScope, nativeAssetId: AssetId, entry: Entry): Promise<void> => {
    if (entry.inFlight) return entry.inFlight

    entry.changedDuringRead = false

    const read = (async () => {
      let landed: Landed

      try {
        landed = await readNode(scope, nativeAssetId)
      } catch (error) {
        log.warn('Reading Lightning holdings failed', { chainId: scope.chainId, error })

        // A read that landed before stays shown, as a failed refetch keeps its data.
        landed = {
          read:
            entry.read.state.state === 'ready'
              ? entry.read
              : {
                  positions: [],
                  state: {
                    error: error instanceof Error ? error.message : String(error),
                    state: 'error',
                  },
                },
          staleAfter: RETRY_AFTER_FAILURE_MS,
        }
      } finally {
        entry.inFlight = null
      }

      // Cleared by a lock, an account removal or a new node meanwhile: the read is nobody's any
      // more.
      if (entries.get(keyOf(scope)) !== entry) return

      const { read } = landed

      if (read.state.state === 'loading' && entry.read.state.state === 'ready') {
        // The node is not running yet: the ready read stays shown, refreshing, until it does.
        entry.awaitingNode = true
      } else {
        // A failed read resolves to the shown one; only a new ready read is kept.
        if (read !== entry.read && read.state.state === 'ready') {
          void lastReads.save(scope, {
            nodeId: entry.nodeId,
            positions: read.positions,
            syncedAt: read.state.syncedAt,
          })
        }

        entry.read = read
        entry.awaitingNode = false
      }

      entry.staleAt = entry.changedDuringRead ? 0 : clock.now() + landed.staleAfter
      notify(scope)
    })()

    entry.inFlight = read

    return read
  }

  /** The entry's read, marked refreshing while a newer read is owed. */
  const withRefreshing = (entry: Entry): SourceRead<'lightning'> =>
    entry.read.state.state === 'ready'
      ? {
          ...entry.read,
          state: {
            ...entry.read.state,
            isRefreshing: entry.inFlight !== null || entry.awaitingNode,
          },
        }
      : entry.read

  /**
   * The scope's entry when the account enabled Lightning there; null elsewhere. A new entry
   * starts from the node's kept read, if any, stale so a fresh one starts at once.
   */
  const enabledEntry = async ({ accountGroupId, chain }: HoldingsScope) => {
    const scope = { accountGroupId, chainId: chain.id }
    const key = keyOf(scope)
    const enabled = await enabledChain(scope)

    if (!enabled) {
      entries.delete(key)

      // Lightning not enabled there: a read kept from before goes too, checked once per unlock.
      if (!disabledKeys.has(key)) {
        disabledKeys.add(key)
        void lastReads.remove(scope)
      }

      return null
    }

    disabledKeys.delete(key)

    const { nativeAssetId, nodeId } = enabled
    const current = entries.get(key)

    if (current?.nodeId === nodeId) return { entry: current, nativeAssetId, scope }

    // A recreated node shows nothing of the one before it.
    const kept = current ? null : await lastReads.load(scope)
    // Another read may have made the entry meanwhile.
    const raced = entries.get(key)

    if (raced?.nodeId === nodeId) return { entry: raced, nativeAssetId, scope }

    const entry: Entry = {
      awaitingNode: false,
      changedDuringRead: false,
      inFlight: null,
      nodeId,
      read:
        kept?.nodeId === nodeId
          ? {
              positions: kept.positions,
              state: { isRefreshing: false, state: 'ready', syncedAt: kept.syncedAt },
            }
          : LOADING,
      staleAt: 0,
    }

    entries.set(key, entry)

    return { entry, nativeAssetId, scope }
  }

  events.on('lightningChanged', ({ accountGroupId, chainId }) => {
    if (accountGroupId === undefined || chainId === undefined) return

    // The payload carries the scope's ids as plain strings.
    const scope = { accountGroupId: accountGroupId as AccountGroupId, chainId }
    const entry = entries.get(keyOf(scope))

    if (entry) {
      entry.staleAt = 0
      entry.changedDuringRead = entry.inFlight !== null
    }

    notify(scope)
  })

  return {
    actions: ({ amounts, hasChannel }, { onchain }) => {
      // Each move needs something to move: a top-up the wallet's funds, a withdrawal the node's
      // on-chain funds. light-app's "Open SYM channel": the node holds the asset on-chain but has
      // no channel in it (`MainTab.kt:400-401`).
      const holdsOnNode = BigInt(amounts.onNode) > 0n

      return [
        ...(BigInt(onchain?.amount ?? '0') > 0n ? (['topUp'] as const) : []),
        ...(holdsOnNode ? (['withdraw'] as const) : []),
        ...(holdsOnNode && !hasChannel ? (['openChannel'] as const) : []),
      ]
    },
    clear: () => {
      entries.clear()
      disabledKeys.clear()
    },
    async get(holdingsScope) {
      const enabled = await enabledEntry(holdingsScope)

      if (!enabled) return null

      const { entry, nativeAssetId, scope } = enabled

      if (clock.now() >= entry.staleAt) void run(scope, nativeAssetId, entry)

      return withRefreshing(entry)
    },
    listsCatalog: false,
    onChanged(listener) {
      listeners.add(listener)

      return () => {
        listeners.delete(listener)
      }
    },
    purgeAccount(accountGroupId) {
      const prefix = keyOf({ accountGroupId, chainId: '' })

      for (const key of entries.keys()) {
        if (key.startsWith(prefix)) entries.delete(key)
      }

      for (const key of disabledKeys) {
        if (key.startsWith(prefix)) disabledKeys.delete(key)
      }
    },
    async refresh(holdingsScope) {
      const enabled = await enabledEntry(holdingsScope)

      if (!enabled) return null

      await run(enabled.scope, enabled.nativeAssetId, enabled.entry)

      return withRefreshing(enabled.entry)
    },
  }
}
