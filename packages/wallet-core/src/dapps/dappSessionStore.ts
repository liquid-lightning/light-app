import { CAIP_NOTIFICATIONS, type Caip217Scopes } from '@repo/wallet-rpc'

import type { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import {
  type DappSessionRecord,
  isLiveDappSession,
} from '../accounts/account-registry/model/dapp-session'
import type { DappSessionId } from '../accounts/account-registry/model/identifiers'
import type { ChainGroupWalletChange } from '../chains/ChainGroup'
import type { Clock, Logger, WalletEventPayload, WalletEvents } from '../ports'
import type { DappNotification, DappRequester } from './contract'
import type { DappChains } from './dappChains'
import { dappErrors } from './errors'

type IndexedChain = {
  chainId: string
  /** The owning chain group when the session was indexed; undefined when it could not resolve. */
  chainGroupId: string | undefined
  notifications: readonly string[]
}

/** What the store keeps of a session in memory, never persisted, to serve it while locked. */
export type IndexedDappSession = {
  chains: IndexedChain[]
  expiresAt: number
  requester: DappRequester
  /** The scopes as the dapp sees them; a change is a `wallet_sessionChanged`. */
  shape: string
  /** The whole stored record; any change of it is news to the app. */
  stamp: string
}

/**
 * The stored CAIP-25 sessions as the dApp core reads and writes them, and the notifications their
 * wallet-side changes send. Sessions live in the encrypted account model; an in-memory index
 * keeps what the notifications and the lock rules need while the wallet is locked.
 */
export type DappSessionStore = {
  locked: () => boolean
  /** The unlocked model, expired sessions removed (and announced). Rejects (4100) while locked. */
  read: () => Promise<AccountModelState>
  /**
   * Writes the model, then announces each changed session (`wallet_sessionChanged`) and tells the
   * app (`dappSessionsUpdated`). A `quiet` session changed by its own dapp's request is not
   * announced: the dapp has the answer.
   */
  update: (
    change: (accountModel: AccountModelState) => AccountModelState,
    options?: { quiet?: DappSessionId },
  ) => Promise<AccountModelState>
  /** A live session the index knows, even while locked. */
  indexed: (sessionId: string) => IndexedDappSession | undefined
  /** The session's chain-keyed CAIP-217 scopes with its CAIP-10 accounts. Unlocked only. */
  sessionScopes: (
    session: Pick<DappSessionRecord, 'accountGroupIds' | 'scopes'>,
  ) => Promise<Caip217Scopes>
  subscribe: (listener: (notification: DappNotification) => void) => () => void
}

export type DappSessionStoreDependencies = {
  chains: DappChains
  clock: Clock
  /** Listens to `accountsChanged` / `chainChanged`; emits `dappSessionsUpdated`. */
  events: WalletEvents
  /** The unlocked account model, or null while locked. */
  getAccountModel: () => AccountModelState | null
  logger: Pick<Logger, 'warn'>
  registry: AccountRegistry
  updateAccountModel: (
    update: (accountModel: AccountModelState) => AccountModelState,
  ) => Promise<AccountModelState>
}

export function createDappSessionStore({
  chains,
  clock,
  events,
  getAccountModel,
  logger,
  registry,
  updateAccountModel,
}: DappSessionStoreDependencies): DappSessionStore {
  const listeners = new Set<(notification: DappNotification) => void>()
  // Null until the first unlocked read: the sessions found then are not news.
  let index: Map<string, IndexedDappSession> | null = null
  let syncedModel: AccountModelState | null = null
  let syncing: Promise<void> = Promise.resolve()
  const quiet = new Set<string>()

  const notify = (notification: DappNotification): void => {
    for (const listener of [...listeners]) listener(notification)
  }

  const accountsOn = async (
    session: Pick<DappSessionRecord, 'accountGroupIds'>,
    chainId: string,
  ): Promise<string[]> => {
    try {
      const chain = await chains.resolve(chainId)

      return chain ? await chain.dapps.accountsOn(chainId, session.accountGroupIds) : []
    } catch (error) {
      // The session keeps the chain; it lists no accounts until they resolve.
      logger.warn('[dapps] Could not resolve the connected accounts', { chainId, error })

      return []
    }
  }

  const sessionScopes: DappSessionStore['sessionScopes'] = async session =>
    Object.fromEntries(
      await Promise.all(
        Object.entries(session.scopes).map(async ([chainId, scope]) => [
          chainId,
          {
            accounts: await accountsOn(session, chainId),
            methods: Object.keys(scope.methods).sort(),
            notifications: [...scope.notifications],
          },
        ]),
      ),
    )

  const toIndexed = async (session: DappSessionRecord): Promise<IndexedDappSession> => ({
    chains: await Promise.all(
      Object.entries(session.scopes).map(async ([chainId, scope]) => ({
        chainGroupId: (await chains.resolve(chainId).catch(() => null))?.chain.chainGroupId,
        chainId,
        notifications: scope.notifications,
      })),
    ),
    expiresAt: session.expiresAt,
    requester: session.requester,
    shape: shapeOf(session),
    stamp: JSON.stringify(session),
  })

  const applySync = async (accountModel: AccountModelState): Promise<void> => {
    if (accountModel === syncedModel) return

    const sessions = Object.values(accountModel.dappSessions)
    const next = new Map<string, IndexedDappSession>(
      await Promise.all(
        sessions.map(async session => [session.id, await toIndexed(session)] as const),
      ),
    )
    const previous = index

    syncedModel = accountModel
    index = next

    if (!previous) return

    let changed = next.size !== previous.size

    for (const [id, before] of previous) {
      const after = next.get(id)

      if (after?.stamp === before.stamp) continue

      changed = true

      if (quiet.delete(id)) continue

      // CAIP-316: the wallet revokes with empty scopes; CAIP-311 carries the full updated scopes.
      if (!after) {
        notify({
          method: CAIP_NOTIFICATIONS.sessionChanged,
          params: { sessionId: id, sessionScopes: {} },
        })
      } else if (after.shape !== before.shape) {
        const session = accountModel.dappSessions[id as DappSessionId]

        if (session) {
          notify({
            method: CAIP_NOTIFICATIONS.sessionChanged,
            params: { sessionId: id, sessionScopes: await sessionScopes(session) },
          })
        }
      }
    }

    if (changed) events.emit('dappSessionsUpdated')
  }

  const sync = (accountModel: AccountModelState): Promise<void> => {
    const run = syncing.then(() => applySync(accountModel))

    syncing = run.catch(() => undefined)

    return run
  }

  const update: DappSessionStore['update'] = async (change, { quiet: quietId } = {}) => {
    const current = getAccountModel()

    if (!current) throw dappErrors.locked()

    if (!index) await sync(current)
    if (quietId) quiet.add(quietId)

    try {
      const written = await updateAccountModel(change)
      const latest = getAccountModel()

      // A lock during the write leaves the index as it was, for the lock's empty accounts.
      if (latest) await sync(latest)

      return written
    } finally {
      if (quietId) quiet.delete(quietId)
    }
  }

  const read: DappSessionStore['read'] = async () => {
    const accountModel = getAccountModel()

    if (!accountModel) throw dappErrors.locked()

    const now = clock.now()

    if (Object.values(accountModel.dappSessions).some(s => !isLiveDappSession(s, now))) {
      return update(model => registry.removeExpiredDappSessions(model, clock.now()).accountModel)
    }

    await sync(accountModel)

    return accountModel
  }

  /** The chain group's notifications after `change`, those the session holds, as `wallet_notify`. */
  const notifyChain = (sessionId: string, chain: IndexedChain, change: ChainGroupWalletChange) => {
    const dapps =
      chain.chainGroupId === undefined ? undefined : chains.group(chain.chainGroupId)?.dapps

    for (const notification of dapps?.notificationsAfter(change, chain.chainId) ?? []) {
      if (!chain.notifications.includes(notification.method)) continue

      notify({
        method: CAIP_NOTIFICATIONS.notify,
        params: { notification, scope: chain.chainId, sessionId },
      })
    }
  }

  const liveIndexed = (): [string, IndexedDappSession][] => {
    const now = clock.now()

    return [...(index?.entries() ?? [])].filter(([, session]) => session.expiresAt > now)
  }

  const onAccountsChanged = async (cause: WalletEventPayload['cause']): Promise<void> => {
    // EIP-1193: a locked wallet exposes no accounts.
    if (!getAccountModel()) {
      for (const [sessionId, session] of liveIndexed()) {
        for (const chain of session.chains) {
          notifyChain(sessionId, chain, { accounts: [], cause, event: 'accountsChanged' })
        }
      }

      return
    }

    const accountModel = await read()

    for (const session of Object.values(accountModel.dappSessions)) {
      for (const chain of index?.get(session.id)?.chains ?? []) {
        const accounts = await accountsOn(session, chain.chainId)

        // The lock already told every session it has no accounts.
        if (!getAccountModel()) return

        notifyChain(session.id, chain, { accounts, cause, event: 'accountsChanged' })
      }
    }
  }

  events.on('accountsChanged', ({ cause }) => {
    onAccountsChanged(cause).catch((error: unknown) => {
      logger.warn('[dapps] Could not tell the sessions about the account change', { error })
    })
  })
  events.on('chainChanged', ({ chainId }) => {
    for (const [sessionId, session] of liveIndexed()) {
      const chain = session.chains.find(candidate => candidate.chainId === chainId)

      if (chain) notifyChain(sessionId, chain, { event: 'chainChanged' })
    }
  })

  return {
    indexed: sessionId => liveIndexed().find(([id]) => id === sessionId)?.[1],
    locked: () => getAccountModel() === null,
    read,
    sessionScopes,
    subscribe(listener) {
      listeners.add(listener)

      return () => {
        listeners.delete(listener)
      }
    },
    update,
  }
}

function shapeOf(session: DappSessionRecord): string {
  return JSON.stringify([
    [...session.accountGroupIds].sort(),
    Object.entries(session.scopes)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([chainId, scope]) => [
        chainId,
        Object.keys(scope.methods).sort(),
        [...scope.notifications].sort(),
      ]),
  ])
}
