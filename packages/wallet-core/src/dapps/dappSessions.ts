import type { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { DappSessionRecord } from '../accounts/account-registry/model/dapp-session'
import type { AccountGroupId, DappSessionId } from '../accounts/account-registry/model/identifiers'
import { hostOf } from '../shared/formatters'
import type { DappMethodDescriptor, DappVerification } from './contract'
import type { DappFamilies } from './dappFamilies'
import type { DappSessionStore } from './dappSessionStore'

/** One chain of a connected dapp. */
export type ConnectedDappChain = {
  chainId: string
  familyId: string
  name: string
  /** The family's descriptors of the methods granted on the chain. */
  methods: DappMethodDescriptor[]
  /** The granted methods that run without asking. */
  preApproved: string[]
  events: string[]
}

/** A connected dapp as the wallet's settings list it. */
export type ConnectedDappView = {
  /** The wallet's own record id. */
  sessionId: string
  transport: string
  /** The dapp's host. */
  label: string
  /** The dapp's origin. */
  url: string
  name?: string
  iconUrl?: string
  verification: DappVerification
  accountGroupIds: AccountGroupId[]
  chains: ConnectedDappChain[]
  connectedAt: number
  expiresAt: number
}

/** The wallet's own management of connected dapps. */
export type DappSessions = {
  /** The live sessions. Rejects (4900) while locked. */
  list: () => Promise<ConnectedDappView[]>
  /**
   * Disconnects one account from the session; the session goes with its last account (`ended`),
   * else its dapp hears `scopesChanged`.
   */
  revoke: (input: { sessionId: string; accountGroupId: AccountGroupId }) => Promise<void>
  /**
   * Sets, per chain, which granted methods run without asking; only pre-approvable ones can.
   * Chains left out keep their policy. The dapp hears `scopesChanged`.
   */
  setPolicy: (input: { sessionId: string; preApproved: Record<string, string[]> }) => Promise<void>
}

export type DappSessionsDependencies = {
  families: DappFamilies
  registry: AccountRegistry
  sessions: DappSessionStore
}

export function createDappSessions({
  families,
  registry,
  sessions,
}: DappSessionsDependencies): DappSessions {
  const toChain = async (
    chainId: string,
    scope: DappSessionRecord['scopes'][string],
  ): Promise<ConnectedDappChain> => {
    const family = families.byId(scope.familyId)

    return {
      chainId,
      events: [...scope.events],
      familyId: scope.familyId,
      methods: family?.methods.filter(method => Object.hasOwn(scope.methods, method.id)) ?? [],
      name: (await family?.resolveChain(chainId))?.name ?? chainId,
      preApproved: Object.entries(scope.methods)
        .filter(([, silent]) => silent)
        .map(([method]) => method),
    }
  }

  const toView = async (session: DappSessionRecord): Promise<ConnectedDappView> => ({
    accountGroupIds: [...session.accountGroupIds],
    chains: await Promise.all(
      Object.entries(session.scopes).map(([chainId, scope]) => toChain(chainId, scope)),
    ),
    connectedAt: session.createdAt,
    expiresAt: session.expiresAt,
    ...(session.iconUrl === undefined ? {} : { iconUrl: session.iconUrl }),
    label: hostOf(session.origin) ?? session.origin,
    ...(session.name === undefined ? {} : { name: session.name }),
    sessionId: session.id,
    transport: session.transport,
    url: session.origin,
    verification: session.verification,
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

      const allowed = Object.fromEntries(
        Object.entries(preApproved).flatMap(([chainId, methods]) => {
          const scope = session.scopes[chainId]
          const family = scope ? families.byId(scope.familyId) : undefined

          if (!family) return []

          const preApprovable = new Set(
            family.methods.filter(method => method.preApprovable).map(method => method.id),
          )

          return [[chainId, methods.filter(method => preApprovable.has(method))]]
        }),
      )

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
