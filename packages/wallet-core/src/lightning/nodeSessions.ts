import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { LightningNode, LightningScope } from './contract'

type Session = {
  /** Which record the connection was opened for; another one reconnects. */
  identity: string
  node: Promise<LightningNode>
  /** The connection once open, so a drop closes it at once. */
  opened: LightningNode | null
  /** Payments running on the connection. */
  inFlight: number
  /** Released while payments ran: closes once the last one settles. */
  dropWhenIdle: boolean
  /** When this connection first saw the node not running, until it runs. */
  notRunningSince: number | null
}

/**
 * Open node connections per (account, chain), opened lazily. `release` (lock, app background)
 * closes them, except one with a payment in flight, which closes once its payments settle.
 */
export type NodeSessions = {
  /** The scope's connection for `identity`, opened by `open` when there is none. */
  node: (
    scope: LightningScope,
    identity: string,
    open: () => Promise<LightningNode>,
  ) => Promise<LightningNode>
  /** Runs a payment on the scope's connection, keeping it open through a `release`. */
  holding: <T>(scope: LightningScope, task: () => Promise<T>) => Promise<T>
  /** When the scope's connection first saw the node not running (`now` the first time). */
  notRunningSince: (scope: LightningScope, now: number) => number
  /** The node runs: the next not-running phase starts a new wait. */
  markRunning: (scope: LightningScope) => void
  /** Closes the scope's connection now. */
  drop: (scope: LightningScope) => void
  /** Closes every connection of the account group now. */
  dropAccount: (accountGroupId: AccountGroupId) => void
  release: () => void
}

const SCOPE_SEPARATOR = '::'

function scopeKey({ accountGroupId, chainId }: LightningScope): string {
  return `${accountGroupId}${SCOPE_SEPARATOR}${chainId}`
}

function close(session: Session): void {
  if (session.opened) {
    session.opened.close()

    return
  }

  // A connection that failed to open rejected its caller already; nothing is left to close.
  session.node.then(
    node => node.close(),
    () => {},
  )
}

export function createNodeSessions(): NodeSessions {
  const sessions = new Map<string, Session>()

  const dropKey = (key: string): void => {
    const session = sessions.get(key)

    if (!session) return

    sessions.delete(key)
    close(session)
  }

  return {
    node(scope, identity, open) {
      const key = scopeKey(scope)
      const known = sessions.get(key)

      if (known?.identity === identity) {
        known.dropWhenIdle = false

        return known.node
      }

      if (known) dropKey(key)

      const session: Session = {
        dropWhenIdle: false,
        identity,
        inFlight: 0,
        node: open(),
        notRunningSince: null,
        opened: null,
      }

      sessions.set(key, session)
      session.node.then(
        node => {
          session.opened = node
        },
        () => {
          // The caller gets the rejection; the next call opens anew.
          if (sessions.get(key) === session) sessions.delete(key)
        },
      )

      return session.node
    },

    async holding(scope, task) {
      const key = scopeKey(scope)
      const session = sessions.get(key)

      if (!session) return task()

      session.inFlight += 1

      try {
        return await task()
      } finally {
        session.inFlight -= 1

        if (session.inFlight === 0 && session.dropWhenIdle && sessions.get(key) === session) {
          dropKey(key)
        }
      }
    },

    notRunningSince(scope, now) {
      const session = sessions.get(scopeKey(scope))

      if (!session) return now

      session.notRunningSince ??= now

      return session.notRunningSince
    },

    markRunning(scope) {
      const session = sessions.get(scopeKey(scope))

      if (session) session.notRunningSince = null
    },

    drop: scope => dropKey(scopeKey(scope)),

    dropAccount(accountGroupId) {
      const prefix = `${accountGroupId}${SCOPE_SEPARATOR}`

      for (const key of [...sessions.keys()]) {
        if (key.startsWith(prefix)) dropKey(key)
      }
    },

    release() {
      for (const [key, session] of [...sessions]) {
        if (session.inFlight > 0) session.dropWhenIdle = true
        else dropKey(key)
      }
    },
  }
}
