import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { LightningScope, Msat } from './contract'

/** A BOLT12 payment as started on this phone. Unix ms. */
export type StartedBolt12Payment = {
  request: string
  amount: Msat | null
  description: string | null
  createdAt: number
}

/** A started payment the node may not list yet (`live`). */
export type LiveBolt12Payment = StartedBolt12Payment & { status: 'routing' | 'unknown' }

/**
 * BOLT12 payments (offers, invoices) started on this phone, in memory, as light-app keeps its live
 * payments (`WalletRepository.kt:424`). Such a payment has no hash before the node answers: while
 * its pay call runs, and after one of unknown outcome, only its request string tells it from a new
 * payment of the request. Once its hash is known it keeps the description the node does not store.
 */
export type Bolt12Payments = {
  /** The pay call of `payment` starts; returns the handle its outcome is told through. */
  start: (scope: LightningScope, payment: StartedBolt12Payment) => Bolt12PaymentHandle
  /** Whether a pay call of `request` started on the scope is still running. */
  isRouting: (scope: LightningScope, request: string) => boolean
  /** A payment of `request` on the scope whose outcome is unknown. */
  isUnresolved: (scope: LightningScope, request: string) => boolean
  /**
   * The node lists `paymentHash` final for `request` (a BOLT12 invoice paid as is): a payment of
   * it of unknown outcome is resolved.
   */
  resolve: (scope: LightningScope, request: string, paymentHash: string) => void
  /** Drops the payments of `request` of unknown outcome (the user checked the node's activity). */
  clear: (scope: LightningScope, request: string) => void
  /** The scope's payments in flight or of unknown outcome, newest first. */
  live: (scope: LightningScope) => LiveBolt12Payment[]
  /** The request strings of the scope's payments of unknown outcome. */
  unresolved: (scope: LightningScope) => string[]
  /** The description of the scope's payment with `paymentHash` or paying `bolt12`. */
  descriptionOf: (
    scope: LightningScope,
    payment: { paymentHash: string; bolt12: string | null },
  ) => string | null
  removeAccount: (accountGroupId: AccountGroupId) => void
}

export type Bolt12PaymentHandle = {
  /** The node paid it (or listed its outcome) under `paymentHash`. */
  answered: (paymentHash: string) => void
  /** The call failed and the payment did not go out. */
  failed: () => void
  /** The call failed with an unknown outcome: the payment may have gone out. */
  unknown: () => void
}

type Entry = StartedBolt12Payment & {
  scope: LightningScope
  status: LiveBolt12Payment['status'] | 'answered'
  paymentHash: string | null
}

const isLive = (entry: Entry): entry is Entry & { status: LiveBolt12Payment['status'] } =>
  entry.status !== 'answered'

const isSameScope = (a: LightningScope, b: LightningScope) =>
  a.accountGroupId === b.accountGroupId && a.chainId === b.chainId

export function createBolt12Payments(): Bolt12Payments {
  const entries = new Set<Entry>()
  const unresolvedOf = (scope: LightningScope, request: string) =>
    [...entries].filter(
      entry =>
        entry.status === 'unknown' && entry.request === request && isSameScope(entry.scope, scope),
    )

  return {
    start(scope, payment) {
      const entry: Entry = { ...payment, paymentHash: null, scope, status: 'routing' }

      entries.add(entry)

      return {
        answered(paymentHash) {
          entry.paymentHash = paymentHash
          entry.status = 'answered'
        },
        failed: () => entries.delete(entry),
        unknown() {
          entry.status = 'unknown'
        },
      }
    },

    isUnresolved: (scope, request) => unresolvedOf(scope, request).length > 0,

    isRouting: (scope, request) =>
      [...entries].some(
        entry =>
          entry.status === 'routing' &&
          entry.request === request &&
          isSameScope(entry.scope, scope),
      ),

    resolve(scope, request, paymentHash) {
      for (const entry of unresolvedOf(scope, request)) {
        entry.paymentHash = paymentHash
        entry.status = 'answered'
      }
    },

    clear(scope, request) {
      for (const entry of unresolvedOf(scope, request)) entries.delete(entry)
    },

    live: scope =>
      [...entries]
        .filter(isLive)
        .filter(entry => isSameScope(entry.scope, scope))
        .map(({ amount, createdAt, description, request, status }) => ({
          amount,
          createdAt,
          description,
          request,
          status,
        }))
        .sort((a, b) => b.createdAt - a.createdAt),

    unresolved: scope =>
      [...entries]
        .filter(entry => entry.status === 'unknown' && isSameScope(entry.scope, scope))
        .map(entry => entry.request),

    descriptionOf(scope, { bolt12, paymentHash }) {
      for (const entry of entries) {
        if (
          isSameScope(entry.scope, scope) &&
          (entry.paymentHash === paymentHash || (bolt12 !== null && entry.request === bolt12))
        ) {
          return entry.description
        }
      }

      return null
    },

    removeAccount(accountGroupId) {
      for (const entry of [...entries]) {
        if (entry.scope.accountGroupId === accountGroupId) entries.delete(entry)
      }
    },
  }
}
