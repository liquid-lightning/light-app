import type { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import type { DappSessionRecord } from '../accounts/account-registry/model/dapp-session'
import type { AccountGroupId, DappSessionId } from '../accounts/account-registry/model/identifiers'
import type { ChainId } from '../chains/ChainRecord'
import type { ChainFamily } from '../chains/families'
import { listConnectableAccountGroups } from './connectableAccounts'
import type { DappMethod } from './connectConfirmation'
import type { DappRequester } from './contract'
import { buildDappAccountScope } from './dappAccountScope'
import type { DappChains } from './dappChains'
import type { DappSessionStore } from './dappSessionStore'
import { dappErrors } from './errors'

/** One chain of a connected dapp. */
export type ConnectedDappChain = {
  chainId: ChainId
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
  /** The account a request that names none runs on; null when none of them is in the wallet. */
  defaultAccountGroupId: AccountGroupId | null
  /** The session's chains that a family still serves. */
  chains: ConnectedDappChain[]
  connectedAt: number
  expiresAt: number
}

/** The wallet's own management of connected dapps. */
export type DappSessions = {
  /** The live sessions. Rejects (4100) while locked. */
  list: () => Promise<ConnectedDappView[]>
  /** Ends the session, for every account of it. The dapp hears `wallet_sessionChanged`, empty. */
  revoke: (input: { sessionId: string }) => Promise<void>
  /**
   * Replaces the accounts the dapp sees; at least one, each of the wallet's. The dapp hears
   * `wallet_sessionChanged`. A default account left out gives way to the wallet's selected one.
   */
  setAccounts: (input: { sessionId: string; accountGroupIds: AccountGroupId[] }) => Promise<void>
  /**
   * Names which of the session's accounts a request that names none runs on. The dapp's scopes
   * do not change, so it hears nothing.
   */
  setDefaultAccount: (input: { sessionId: string; accountGroupId: AccountGroupId }) => Promise<void>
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

  const toView = async (
    session: DappSessionRecord,
    accountModel: AccountModelState,
  ): Promise<ConnectedDappView> => ({
    accountGroupIds: [...session.accountGroupIds],
    chains: (
      await Promise.all(
        Object.entries(session.scopes).map(([chainId, scope]) => toChain(chainId, scope)),
      )
    ).filter(chain => chain !== null),
    connectedAt: session.createdAt,
    defaultAccountGroupId:
      buildDappAccountScope({ ...session, accountModel }).default?.accountGroupId ?? null,
    expiresAt: session.expiresAt,
    requester: session.requester,
    sessionId: session.id,
  })

  return {
    async list() {
      const accountModel = await sessions.read()

      return Promise.all(
        Object.values(accountModel.dappSessions).map(session => toView(session, accountModel)),
      )
    },

    async revoke({ sessionId }) {
      await sessions.read()
      await sessions.update(
        model =>
          registry.revokeDappSession({
            accountModel: model,
            sessionId: sessionId as DappSessionId,
          }).accountModel,
      )
    },

    async setAccounts({ accountGroupIds, sessionId }) {
      const chosen = new Set(accountGroupIds)
      const granted = listConnectableAccountGroups(await sessions.read())
        .map(group => group.id)
        .filter(id => chosen.has(id))

      if (granted.length === 0 || granted.length !== chosen.size) {
        throw dappErrors.invalidParams('A connected dapp holds at least one account of the wallet.')
      }

      await sessions.update(model =>
        registry.setDappSessionAccounts({
          accountGroupIds: granted,
          accountModel: model,
          sessionId: sessionId as DappSessionId,
        }),
      )
    },

    async setDefaultAccount({ accountGroupId, sessionId }) {
      await sessions.read()
      await sessions.update(model => {
        // As it is once earlier changes are in: writing back an older list would undo them.
        const session = model.dappSessions[sessionId as DappSessionId]

        if (!session) return model

        if (!session.accountGroupIds.includes(accountGroupId)) {
          throw dappErrors.invalidParams("The account is not one of the dapp's.")
        }

        return registry.setDappSessionAccounts({
          accountGroupIds: session.accountGroupIds,
          accountModel: model,
          defaultAccountGroupId: accountGroupId,
          sessionId: session.id,
        })
      })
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
