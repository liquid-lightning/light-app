import type { AccountRegistry } from '../accounts/account-registry/AccountRegistry'
import type { AccountModelState } from '../accounts/account-registry/model/account-model'
import type { DappSessionRecord } from '../accounts/account-registry/model/dapp-session'
import type { AccountGroupId, DappSessionId } from '../accounts/account-registry/model/identifiers'
import type { WalletEvents } from '../ports'
import { hostOf } from '../shared/formatters'
import { dappAuthorizationErrors } from './errors'
import { preApprovedOnly } from './methodPolicyPresentation'

/** A connected dapp as the wallet's settings list it. */
export type ConnectedDappView = {
  sessionId: string
  /** The dapp's host. */
  label: string
  /** The dapp's origin. */
  url: string
  iconUrl?: string
  accountGroupIds: AccountGroupId[]
  chains: string[]
  methods: string[]
  /** Per granted method: whether it runs without asking (reads only). */
  methodPolicy: Record<string, boolean>
  events: string[]
  connectedAt?: number
}

/** The wallet's own management of connected dapps (was the extension's internal dappSessions RPC). */
export type DappSessions = {
  /** Every stored session, expired ones included. Rejects (4900) while locked. */
  list: () => Promise<ConnectedDappView[]>
  /**
   * Disconnects one account from the session; the session goes with its last account. Emits
   * `accountsChanged`, and `wallet_sessionChanged` when the session went.
   */
  revoke: (input: { sessionId: string; accountGroupId: AccountGroupId }) => Promise<void>
  /** Sets which granted methods run without asking; only reads can. Emits `wallet_sessionChanged`. */
  setPolicy: (input: { sessionId: string; methods: Record<string, boolean> }) => Promise<void>
}

export type DappSessionsDependencies = {
  events: Pick<WalletEvents, 'emit'>
  getAccountModel: () => AccountModelState | null
  registry: AccountRegistry
  updateAccountModel: (
    update: (accountModel: AccountModelState) => AccountModelState,
  ) => Promise<AccountModelState>
}

export function createDappSessions({
  events,
  getAccountModel,
  registry,
  updateAccountModel,
}: DappSessionsDependencies): DappSessions {
  return {
    async list() {
      const accountModel = getAccountModel()

      if (!accountModel) {
        throw dappAuthorizationErrors.walletLocked('Unlock the wallet to view connected dapps.')
      }

      return Object.values(accountModel.dappSessions).map(toView)
    },

    async revoke({ accountGroupId, sessionId }) {
      let outcome = { revoked: false, sessionRemoved: false }

      await updateAccountModel(model => {
        const result = registry.revokeAccountFromDappSession({
          accountGroupId,
          accountModel: model,
          sessionId: sessionId as DappSessionId,
        })

        outcome = { revoked: result.revoked, sessionRemoved: result.sessionRemoved }

        return result.accountModel
      })

      if (!outcome.revoked) return

      events.emit('accountsChanged')
      if (outcome.sessionRemoved) events.emit('wallet_sessionChanged')
    },

    async setPolicy({ methods, sessionId }) {
      let updated = false

      await updateAccountModel(model => {
        const result = registry.setDappSessionMethodPolicy({
          accountModel: model,
          methods: preApprovedOnly(methods),
          sessionId: sessionId as DappSessionId,
        })

        updated = result.updated

        return result.accountModel
      })

      if (updated) events.emit('wallet_sessionChanged')
    },
  }
}

function toView(session: DappSessionRecord): ConnectedDappView {
  return {
    accountGroupIds: [...session.scope.accountGroupIds],
    chains: [...session.scope.chains],
    connectedAt: session.createdAt,
    events: [...session.scope.events],
    label: hostOf(session.origin) ?? session.origin,
    methodPolicy: { ...session.scope.methods },
    methods: Object.keys(session.scope.methods),
    sessionId: session.id,
    url: session.origin,
  }
}
