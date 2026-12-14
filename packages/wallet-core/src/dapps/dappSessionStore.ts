import type { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import {
  type DappSessionRecord,
  isLiveDappSession,
} from '../accounts/account-registry/model/dapp-session'
import type { DappSessionId } from '../accounts/account-registry/model/identifiers'
import type { Clock, Logger, WalletEventPayload, WalletEvents } from '../ports'
import type { DappSessionNotice, DappTransportSessionRef, DappWalletChange } from './contract'
import type { DappFamilies } from './dappFamilies'
import { dappAuthorizationErrors, WALLET_LOCKED_MESSAGE } from './errors'

/**
 * The stored dapp sessions as the dApp core reads and writes them, and the notices their changes
 * send. Sessions live in the encrypted account model; an in-memory index (never persisted) keeps
 * what notices need while the wallet is locked.
 */
export type DappSessionStore = {
  /** The unlocked model, expired sessions removed (`ended`). Rejects (4900) while locked. */
  read: () => Promise<AccountModelState>
  /** Writes the model, then tells transports (`scopesChanged`, `ended`) and the app what changed. */
  update: (
    update: (accountModel: AccountModelState) => AccountModelState,
  ) => Promise<AccountModelState>
  /** Removes a session the transport ended itself: no `ended` notice follows. */
  removeQuietly: (sessionId: DappSessionId) => Promise<void>
  /**
   * The family serving `chainId` in a live session the index knows, even while locked;
   * undefined when the index does not know the session or the chain.
   */
  familyIdOf: (session: DappTransportSessionRef, chainId: string) => string | undefined
  /** The session's dapp-facing accounts on one of its chains; none when they cannot resolve. */
  accountsOn: (
    session: Pick<DappSessionRecord, 'accountGroupIds' | 'origin' | 'scopes'>,
    chainId: string,
  ) => Promise<string[]>
  subscribe: (listener: (notice: DappSessionNotice) => void) => () => void
}

export type DappSessionStoreDependencies = {
  clock: Clock
  /** Listens to `accountsChanged` / `chainChanged`; emits `wallet_sessionChanged`. */
  events: WalletEvents
  families: DappFamilies
  /** The unlocked account model, or null while locked. */
  getAccountModel: () => AccountModelState | null
  logger: Pick<Logger, 'warn'>
  registry: AccountRegistry
  updateAccountModel: (
    update: (accountModel: AccountModelState) => AccountModelState,
  ) => Promise<AccountModelState>
}

type IndexedChain = { chainId: string; events: readonly string[]; familyId: string }

type IndexedSession = {
  chains: IndexedChain[]
  expiresAt: number
  ref: DappTransportSessionRef
  /** What the transport shows of the session; a change is a `scopesChanged`. */
  shape: string
}

function requireUnlocked(accountModel: AccountModelState | null): AccountModelState {
  if (!accountModel) throw dappAuthorizationErrors.walletLocked(WALLET_LOCKED_MESSAGE)

  return accountModel
}

export function createDappSessionStore({
  clock,
  events,
  families,
  getAccountModel,
  logger,
  registry,
  updateAccountModel,
}: DappSessionStoreDependencies): DappSessionStore {
  const listeners = new Set<(notice: DappSessionNotice) => void>()
  // Null until the first unlocked read: the sessions found then are not news.
  let index: Map<DappSessionId, IndexedSession> | null = null
  let syncedModel: AccountModelState | null = null
  // Sessions their transport is removing: they go without an `ended` notice.
  const forgotten = new Set<DappSessionId>()

  const notify = (notice: DappSessionNotice): void => {
    for (const listener of [...listeners]) listener(notice)
  }

  const sync = (accountModel: AccountModelState): void => {
    if (accountModel === syncedModel) return

    syncedModel = accountModel

    const next = new Map(
      Object.values(accountModel.dappSessions).map(session => [session.id, toIndexed(session)]),
    )
    const previous = index

    index = next

    if (!previous) return

    let changed = false

    for (const [id, before] of previous) {
      const after = next.get(id)

      if (!after) {
        changed = true
        if (!forgotten.delete(id)) notify({ session: before.ref, type: 'ended' })
      } else if (after.shape !== before.shape) {
        changed = true
        notify({ session: after.ref, type: 'scopesChanged' })
      }
    }

    for (const id of next.keys()) {
      if (!previous.has(id)) changed = true
    }

    if (changed) events.emit('wallet_sessionChanged')
  }

  const update: DappSessionStore['update'] = async change => {
    const current = requireUnlocked(getAccountModel())

    if (!index) sync(current)

    const written = await updateAccountModel(change)
    const latest = getAccountModel()

    // A lock during the write leaves the index as it was, for the lock's empty accounts.
    if (latest) sync(latest)

    return written
  }

  const read: DappSessionStore['read'] = async () => {
    const accountModel = requireUnlocked(getAccountModel())
    const now = clock.now()

    if (Object.values(accountModel.dappSessions).some(s => !isLiveDappSession(s, now))) {
      return update(model => registry.removeExpiredDappSessions(model, clock.now()).accountModel)
    }

    sync(accountModel)

    return accountModel
  }

  const accountsOn: DappSessionStore['accountsOn'] = async (session, chainId) => {
    const scope = session.scopes[chainId]
    const family = scope ? families.byId(scope.familyId) : undefined

    if (!family) return []

    try {
      return await family.resolveAccounts({
        accountGroupIds: session.accountGroupIds,
        chainId,
        origin: session.origin,
      })
    } catch (error) {
      // The session keeps the chain; it lists no accounts until they resolve.
      logger.warn('[dapps] Could not resolve the connected accounts', { chainId, error })

      return []
    }
  }

  const sendEvent = (
    ref: DappTransportSessionRef,
    chain: IndexedChain,
    name: string,
    data: unknown,
  ): void => {
    if (chain.events.includes(name))
      notify({ chainId: chain.chainId, data, name, session: ref, type: 'event' })
  }

  const sendFollowUps = (
    ref: DappTransportSessionRef,
    chain: IndexedChain,
    change: DappWalletChange,
  ): void => {
    for (const event of families.byId(chain.familyId)?.followUpEvents?.(change, chain.chainId) ??
      []) {
      sendEvent(ref, chain, event.name, event.data)
    }
  }

  const liveIndexed = (): IndexedSession[] => {
    const now = clock.now()

    return [...(index?.values() ?? [])].filter(session => session.expiresAt > now)
  }

  /** A lock or unlock changes no account, so no family follow-up goes with it. */
  const onAccountsChanged = async (cause: WalletEventPayload['cause']): Promise<void> => {
    if (!getAccountModel()) {
      for (const session of liveIndexed()) {
        for (const chain of session.chains) {
          sendEvent(session.ref, chain, 'accountsChanged', [])
          if (!cause) sendFollowUps(session.ref, chain, 'accounts')
        }
      }

      return
    }

    const accountModel = await read()

    for (const session of Object.values(accountModel.dappSessions)) {
      const ref = refOf(session)

      for (const chain of indexedChains(session)) {
        const accounts = await accountsOn(session, chain.chainId)

        // The lock already told every session it has no accounts.
        if (!getAccountModel()) return

        sendEvent(ref, chain, 'accountsChanged', accounts)
        if (!cause) sendFollowUps(ref, chain, 'accounts')
      }
    }
  }

  const onChainChanged = (chainId: string): void => {
    for (const session of liveIndexed()) {
      const chain = session.chains.find(candidate => candidate.chainId === chainId)

      if (!chain) continue

      sendEvent(session.ref, chain, 'chainChanged', chainId)
      sendFollowUps(session.ref, chain, 'chain')
    }
  }

  events.on('accountsChanged', ({ cause }) => {
    onAccountsChanged(cause).catch((error: unknown) => {
      logger.warn('[dapps] Could not tell the sessions about the account change', { error })
    })
  })
  events.on('chainChanged', ({ chainId }) => {
    if (chainId) onChainChanged(chainId)
  })

  return {
    accountsOn,
    familyIdOf(session, chainId) {
      const indexed = liveIndexed().find(
        candidate =>
          candidate.ref.transport === session.transport && candidate.ref.id === session.id,
      )

      return indexed?.chains.find(chain => chain.chainId === chainId)?.familyId
    },
    read,
    async removeQuietly(sessionId) {
      forgotten.add(sessionId)

      try {
        await update(
          model => registry.revokeDappSession({ accountModel: model, sessionId }).accountModel,
        )
      } catch (error) {
        forgotten.delete(sessionId)
        throw error
      }
    },
    subscribe(listener) {
      listeners.add(listener)

      return () => {
        listeners.delete(listener)
      }
    },
    update,
  }
}

export function refOf(session: DappSessionRecord): DappTransportSessionRef {
  return { id: session.transportSessionId, transport: session.transport }
}

function indexedChains(session: DappSessionRecord): IndexedChain[] {
  return Object.entries(session.scopes).map(([chainId, scope]) => ({
    chainId,
    events: scope.events,
    familyId: scope.familyId,
  }))
}

function toIndexed(session: DappSessionRecord): IndexedSession {
  return {
    chains: indexedChains(session),
    expiresAt: session.expiresAt,
    ref: refOf(session),
    shape: JSON.stringify([
      [...session.accountGroupIds].sort(),
      Object.entries(session.scopes)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([chainId, scope]) => [
          chainId,
          Object.entries(scope.methods).sort(([left], [right]) => left.localeCompare(right)),
          scope.events,
        ]),
    ]),
  }
}
