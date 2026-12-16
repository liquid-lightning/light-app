import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { AssetId } from '../wallet/types'
import type { LightningScope, Msat, PaymentResult } from './contract'
import { isLightningError } from './errors'

/** A payment this phone started, as known before the node reports it. Unix ms. */
export type StartedPayment = {
  paymentHash: string
  assetId: AssetId
  amount: Msat
  description: string | null
  bolt11: string | null
  createdAt: number
}

/** A started payment not final yet; `routing`: its pay call is still running. */
export type PendingPayment = StartedPayment & { routing: boolean }

type Entry = StartedPayment & {
  scope: LightningScope
  result: Promise<PaymentResult>
  /** The pay call answered (resolved or rejected). */
  answered: boolean
  /** What `result` resolved to, once it did. */
  outcome: PaymentResult | null
  /** The node reported the payment final: it no longer counts as pending here. */
  settled: boolean
  /** Its outcome is unknown because the node was `unavailable`: ember did not forward the call. */
  unforwarded: boolean
}

/**
 * Payments started on this phone, in memory: a repeated idempotency key, or the hash of a payment
 * not failed, joins the first payment instead of paying again. A payment whose outcome is unknown
 * (transport failure, timeout) is `pending` until the node reports it final.
 */
export type PendingPayments = {
  /**
   * The payment started on the scope under `idempotencyKey`, else one for `paymentHash` that did
   * not fail (the node refuses to pay a hash twice).
   */
  known: (
    scope: LightningScope,
    idempotencyKey: string,
    paymentHash: string,
  ) => Promise<PaymentResult> | undefined
  /**
   * Runs `pay` under `idempotencyKey`. A provider failure that leaves the outcome unknown
   * (`transport`, `unavailable`) resolves to `pending`; any other failure rejects and frees the key.
   */
  start: (
    scope: LightningScope,
    idempotencyKey: string,
    payment: StartedPayment,
    pay: () => Promise<PaymentResult>,
  ) => Promise<PaymentResult>
  /** The scope's payments in flight or of unknown outcome, newest first. */
  pending: (scope: LightningScope) => PendingPayment[]
  /**
   * The description a payment of `paymentHash` started on the scope was made with, final ones
   * too: the node's list may not carry it.
   */
  descriptionOf: (scope: LightningScope, paymentHash: string) => string | null
  /** Whether a pay call of `paymentHash` started on the scope is still running. */
  routing: (scope: LightningScope, paymentHash: string) => boolean
  /** The node reported `paymentHash` final on the scope: `result` becomes its outcome. */
  settle: (scope: LightningScope, result: Exclude<PaymentResult, { status: 'pending' }>) => void
  /**
   * The running node reports no payment of `paymentHash` on the scope: one pending here because
   * the node was `unavailable` was never made, so its key and hash are freed.
   */
  forgetUnforwarded: (scope: LightningScope, paymentHash: string) => void
  removeAccount: (accountGroupId: AccountGroupId) => void
}

const isSameScope = (a: LightningScope, b: LightningScope) =>
  a.accountGroupId === b.accountGroupId && a.chainId === b.chainId

export function createPendingPayments(): PendingPayments {
  const entries = new Map<string, Entry>()

  return {
    known(scope, idempotencyKey, paymentHash) {
      const outcomeOf = (entry: Entry) =>
        entry.outcome ? Promise.resolve(entry.outcome) : entry.result
      const byKey = entries.get(idempotencyKey)

      if (byKey) return outcomeOf(byKey)

      for (const entry of entries.values()) {
        if (
          entry.paymentHash === paymentHash &&
          isSameScope(entry.scope, scope) &&
          entry.outcome?.status !== 'failed'
        ) {
          return outcomeOf(entry)
        }
      }

      return undefined
    },

    start(scope, idempotencyKey, payment, pay) {
      const entry: Entry = {
        ...payment,
        answered: false,
        outcome: null,
        // A final outcome settles it; `pending` keeps it listed until the node reports it.
        result: pay().then(
          result => {
            entry.answered = true

            // The node may have reported it final meanwhile; that outcome stands.
            if (!entry.settled) {
              entry.outcome = result
              entry.settled = result.status !== 'pending'
            }

            return entry.outcome ?? result
          },
          (error: unknown) => {
            entry.answered = true

            if (isLightningError(error, 'transport') || isLightningError(error, 'unavailable')) {
              entry.unforwarded = isLightningError(error, 'unavailable')
              entry.outcome ??= { paymentHash: payment.paymentHash, status: 'pending' }

              return entry.outcome
            }

            // Not sent: the key may pay anew.
            if (entries.get(idempotencyKey) === entry) entries.delete(idempotencyKey)

            throw error
          },
        ),
        scope,
        settled: false,
        unforwarded: false,
      }

      entries.set(idempotencyKey, entry)

      return entry.result
    },

    pending(scope) {
      return [...entries.values()]
        .filter(entry => !entry.settled && isSameScope(entry.scope, scope))
        .map(({ amount, answered, bolt11, createdAt, description, paymentHash, assetId }) => ({
          amount,
          bolt11,
          createdAt,
          description,
          paymentHash,
          assetId,
          routing: !answered,
        }))
        .sort((a, b) => b.createdAt - a.createdAt)
    },

    descriptionOf(scope, paymentHash) {
      for (const entry of entries.values()) {
        if (
          entry.paymentHash === paymentHash &&
          entry.description !== null &&
          isSameScope(entry.scope, scope)
        ) {
          return entry.description
        }
      }

      return null
    },

    routing(scope, paymentHash) {
      for (const entry of entries.values()) {
        if (
          !entry.answered &&
          entry.paymentHash === paymentHash &&
          isSameScope(entry.scope, scope)
        ) {
          return true
        }
      }

      return false
    },

    settle(scope, result) {
      for (const entry of entries.values()) {
        if (entry.paymentHash === result.paymentHash && isSameScope(entry.scope, scope)) {
          entry.outcome = result
          entry.settled = true
        }
      }
    },

    forgetUnforwarded(scope, paymentHash) {
      for (const [key, entry] of [...entries]) {
        if (
          entry.unforwarded &&
          !entry.settled &&
          entry.paymentHash === paymentHash &&
          isSameScope(entry.scope, scope)
        ) {
          entries.delete(key)
        }
      }
    },

    removeAccount(accountGroupId) {
      for (const [key, entry] of [...entries]) {
        if (entry.scope.accountGroupId === accountGroupId) entries.delete(key)
      }
    },
  }
}
