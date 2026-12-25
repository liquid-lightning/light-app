import type { AccountGroupId } from '../accounts/account-registry/model/identifiers'
import type { LightningNode, LightningScope } from './contract'

/** What the node's reads say, by id: each fact's state as one comparable text. */
type Facts = Map<string, string>

/** The facts of one kind last read. */
type Known = {
  facts: Facts
  /** Whether a read of every fact of the kind landed: only then is an unknown one new. */
  isWhole: boolean
  /** When the read that gave them started, counted. */
  order: number
}

type Watched = {
  /** Per kind of read. */
  known: Map<string, Known>
  /** The reads started by the last announcement: every one of them was told to read again. */
  toldUntil: number
}

/**
 * Notices money moving on the node, whoever reads it. The node announces nothing, and many
 * readers read it, each at its own pace: the first one to see a change would otherwise show it
 * alone. Every connection the core opens is watched, so a read that differs from the last one
 * runs `changed`, and the same read again does not.
 *
 * One payment shows in several kinds of read. An announcement has every reader read again, so
 * what differs only from reads before it is no news.
 */
export type NodeWatch = {
  /** The scope's change was announced, by the watch or by whoever moved the money. */
  told: (scope: LightningScope) => void
  /** `node`, its reads of money compared with the scope's earlier ones. */
  watching: (scope: LightningScope, node: LightningNode) => LightningNode
  /** The scope's node is another one now: what it holds is no change. */
  forget: (scope: LightningScope) => void
  forgetAccount: (accountGroupId: AccountGroupId) => void
  clear: () => void
}

const scopeKey = ({ accountGroupId, chainId }: LightningScope) => `${accountGroupId}::${chainId}`

/** The items' states by id, the same whatever order the node lists them in. */
function factsOf<T>(
  items: readonly T[],
  idOf: (item: T) => string,
  stateOf: (item: T) => string,
): Facts {
  const facts: Facts = new Map()

  for (const item of items) {
    const id = idOf(item)
    const same = facts.get(id)

    // Several outputs of one transaction, several attempts at one payment.
    facts.set(
      id,
      same === undefined ? stateOf(item) : [...same.split('|'), stateOf(item)].sort().join('|'),
    )
  }

  return facts
}

const confirmation = ({ blockHeight }: { blockHeight: number | null }) =>
  blockHeight === null ? 'unconfirmed' : 'confirmed'

export function createNodeWatch(changed: (scope: LightningScope) => void): NodeWatch {
  /** Per scope. */
  const watched = new Map<string, Watched>()
  let reads = 0

  const watchedOf = (scope: LightningScope): Watched => {
    const key = scopeKey(scope)
    const scopeWatched = watched.get(key) ?? { known: new Map<string, Known>(), toldUntil: 0 }

    watched.set(key, scopeWatched)

    return scopeWatched
  }

  const land = (scope: LightningScope, kind: string, { facts, isWhole, order }: Known): void => {
    const { known, toldUntil } = watchedOf(scope)
    const last = known.get(kind)

    if (!last) {
      known.set(kind, { facts, isWhole, order })

      return
    }

    // Started before the last one landed did: it may tell what that one already saw change.
    if (order < last.order) return

    const isTold = last.order <= toldUntil
    let differs = isWhole && last.isWhole && facts.size !== last.facts.size

    for (const [id, state] of facts) {
      const before = last.facts.get(id)

      differs ||= before === undefined ? last.isWhole : before !== state
      if (!isWhole) last.facts.set(id, state)
    }

    if (isWhole) last.facts = facts
    last.isWhole ||= isWhole
    last.order = order

    if (differs && !isTold) changed(scope)
  }

  return {
    clear: () => watched.clear(),
    forget: scope => watched.delete(scopeKey(scope)),
    forgetAccount(accountGroupId) {
      const prefix = scopeKey({ accountGroupId, chainId: '' })

      for (const key of [...watched.keys()]) {
        if (key.startsWith(prefix)) watched.delete(key)
      }
    },
    told(scope) {
      watchedOf(scope).toldUntil = reads
    },
    watching(scope, node) {
      const following = async <T>(
        kind: string,
        read: () => Promise<T>,
        factsIn: (value: T) => Facts,
        isWhole = true,
      ): Promise<T> => {
        const order = ++reads
        const value = await read()

        land(scope, kind, { facts: factsIn(value), isWhole, order })

        return value
      }

      return {
        ...node,
        assetTransactions: () =>
          following(
            'asset-transactions',
            () => node.assetTransactions(),
            transactions => factsOf(transactions, ({ txid }) => txid, confirmation),
          ),
        channels: () =>
          following(
            'channels',
            () => node.channels(),
            channels =>
              factsOf(
                channels,
                ({ id }) => id,
                ({ ours, peerConnected, receivable, spendable, state }) =>
                  [state, ours, spendable, receivable, peerConnected].join(' '),
              ),
          ),
        createInvoice: input =>
          following(
            'invoices',
            () => node.createInvoice(input),
            ({ paymentHash, status }) => new Map([[paymentHash, status]]),
            false,
          ),
        funds: () =>
          following(
            'funds',
            () => node.funds(),
            ({ feeBalance, outputs }) =>
              factsOf(
                outputs,
                ({ providerAssetId, txid }) => `${txid}:${providerAssetId}`,
                ({ amount, confirmed, reserved }) => [amount, confirmed, reserved].join(' '),
              ).set('fee-balance', feeBalance),
          ),
        invoices: input =>
          following(
            'invoices',
            () => node.invoices(input),
            invoices =>
              factsOf(
                invoices,
                ({ paymentHash }) => paymentHash,
                ({ status }) => status,
              ),
            input?.paymentHash === undefined,
          ),
        payments: input =>
          following(
            'payments',
            () => node.payments(input),
            payments =>
              factsOf(
                payments,
                ({ paymentHash }) => paymentHash,
                ({ status }) => status,
              ),
            input?.paymentHash === undefined,
          ),
        transactions: () =>
          following(
            'transactions',
            () => node.transactions(),
            transactions => factsOf(transactions, ({ txid }) => txid, confirmation),
          ),
        utxos: () =>
          following(
            'utxos',
            () => node.utxos(),
            utxos =>
              factsOf(
                utxos,
                ({ txid, vout, wallet }) => `${wallet}:${txid}:${vout}`,
                ({ reserved, status }) => `${status} ${reserved}`,
              ),
          ),
      }
    },
  }
}
