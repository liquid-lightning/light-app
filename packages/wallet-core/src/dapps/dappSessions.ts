import type { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { DappSessionRecord } from '../accounts/account-registry/model/dapp-session'
import type { AccountGroupId, DappSessionId } from '../accounts/account-registry/model/identifiers'
import type { ChainFamily } from '../chains/families'
import type { DappMethod } from './connectConfirmation'
import type { DappRequester } from './contract'
import type { DappChains } from './dappChains'
import type { DappSessionStore } from './dappSessionStore'

/** One chain of a connected dapp. */
export type ConnectedDappChain = {
  chainId: string
  family: ChainFamily
  name: string
  /** The methods the session holds on the chain. */
  methods: DappMethod[]
  /** The held reads that run without asking. */
  preApproved: string[]
  notifications: string[]
}

/** A connected dapp as the wallet's settings list it. */
export type ConnectedDappView = {
  /** The CAIP-171 session id. */
  sessionId: string
  requester: DappRequester
  accountGroupIds: AccountGroupId[]
  /** The session's chains that a family still serves. */
  chains: ConnectedDappChain[]
  connectedAt: number
  expiresAt: number
}

/** The wallet's own management of connected dapps. */
export type DappSessions = {
  /** The live sessions. Rejects (4100) while locked. */
  list: () => Promise<ConnectedDappView[]>
  /**
   * Disconnects one account from the session; the session ends with its last account. The dapp
   * hears `wallet_sessionChanged` (empty scopes when the session ended).
   */
  revoke: (input: { sessionId: string; accountGroupId: AccountGroupId }) => Promise<void>
  /**
   * Sets, per chain, which held reads run without asking. Chains left out keep their policy. The
   * dapp's scopes do not change, so it hears nothing.
   */
  setPolicy: (input: { sessionId: string; preApproved: Record<string, string[]> }) => Promise<void>
}

export type DappSessionsDependencies = {
  chains: DappChains
  registry: AccountRegistry
  sessions: DappSessionStore
}

export function createDappSessions({
  chains,
  registry,
  sessions,
}: DappSessionsDependencies): DappSessions {
  const toChain = async (
    chainId: string,
    scope: DappSessionRecord['scopes'][string],
  ): Promise<ConnectedDappChain | null> => {
    const served = await chains.resolve(chainId)

    if (!served) return null

    return {
      family: served.chain.family,
      chainId,
      methods: Object.keys(scope.methods).map(id => ({
        id,
        read: served.readMethods.includes(id),
      })),
      name: served.name,
      notifications: [...scope.notifications],
      preApproved: Object.entries(scope.methods)
        .filter(([, silent]) => silent)
        .map(([method]) => method),
    }
  }

  const toView = async (session: DappSessionRecord): Promise<ConnectedDappView> => ({
    accountGroupIds: [...session.accountGroupIds],
    chains: (
      await Promise.all(
        Object.entries(session.scopes).map(([chainId, scope]) => toChain(chainId, scope)),
      )
    ).filter(chain => chain !== null),
    connectedAt: session.createdAt,
    expiresAt: session.expiresAt,
    requester: session.requester,
    sessionId: session.id,
  })

  return {
    async list() {
      return Promise.all(Object.values((await sessions.read()).dappSessions).map(toView))
    },

    async revoke({ accountGroupId, sessionId }) {
      await sessions.read()
      await sessions.update(
        model =>
          registry.revokeAccountFromDappSession({
            accountGroupId,
            accountModel: model,
            sessionId: sessionId as DappSessionId,
          }).accountModel,
      )
    },

    async setPolicy({ preApproved, sessionId }) {
      const session = (await sessions.read()).dappSessions[sessionId as DappSessionId]

      if (!session) return

      const allowed: Record<string, string[]> = {}

      for (const [chainId, methods] of Object.entries(preApproved)) {
        const served = session.scopes[chainId] ? await chains.resolve(chainId) : null

        if (served) allowed[chainId] = methods.filter(method => served.readMethods.includes(method))
      }

      await sessions.update(
        model =>
          registry.setDappSessionMethodPolicy({
            accountModel: model,
            preApproved: allowed,
            sessionId: session.id,
          }).accountModel,
      )
    },
  }
}
