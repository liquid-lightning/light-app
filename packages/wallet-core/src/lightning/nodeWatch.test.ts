import { describe, expect, test } from 'bun:test'

import type {
  LightningInvoiceStatus,
  LightningNode,
  LightningScope,
  NodeFunds,
  ProviderInvoice,
} from './contract'
import { createNodeWatch } from './nodeWatch'

const SCOPE: LightningScope = { accountGroupId: 'account-group:1', chainId: 'bip122:regtest' }

const output = (txid: string, amount = '1000') => ({
  amount,
  confirmed: true,
  providerAssetId: 'native',
  reserved: false,
  txid,
})
const funds = (...outputs: NodeFunds['outputs']): NodeFunds => ({ feeBalance: '0', outputs })
const invoice = (paymentHash: string, status: LightningInvoiceStatus) =>
  ({ paymentHash, status }) as ProviderInvoice

/** A watched node answering what each test puts in `answers`. */
function setup() {
  const answers = {
    funds: async (): Promise<NodeFunds> => funds(),
    invoices: [] as ProviderInvoice[],
  }
  const changes: LightningScope[] = []
  const watch = createNodeWatch(scope => {
    watch.told(scope)
    changes.push(scope)
  })
  const node = watch.watching(SCOPE, {
    funds: () => answers.funds(),
    invoices: async (input?: { paymentHash?: string }) =>
      answers.invoices.filter(
        ({ paymentHash }) => !input?.paymentHash || paymentHash === input.paymentHash,
      ),
  } as LightningNode)

  return { answers, changes, node, watch }
}

describe('a watched node', () => {
  test('announces money any later read sees first, once, and never the first read', async () => {
    const { answers, changes, node } = setup()

    await node.funds()
    await node.funds()
    expect(changes).toEqual([])

    answers.funds = async () => funds(output('a'), output('b'))
    await node.funds()
    expect(changes).toEqual([SCOPE])

    // The same outputs, listed in another order.
    answers.funds = async () => funds(output('b'), output('a'))
    await node.funds()
    expect(changes).toHaveLength(1)

    answers.funds = async () => funds(output('b'))
    await node.funds()
    expect(changes).toHaveLength(2)
  })

  test('tells apart several outputs of one transaction', async () => {
    const { answers, changes, node } = setup()

    answers.funds = async () => funds(output('a', '1000'), output('a', '2000'))
    await node.funds()
    answers.funds = async () => funds(output('a', '2000'), output('a', '1000'))
    await node.funds()
    expect(changes).toEqual([])

    answers.funds = async () => funds(output('a', '2000'))
    await node.funds()
    expect(changes).toHaveLength(1)
  })

  test('one invoice read alone is compared with what is known of it', async () => {
    const { answers, changes, node } = setup()

    answers.invoices = [invoice('one', 'unpaid'), invoice('two', 'unpaid')]
    // Known only by itself: the others may well have been there.
    await node.invoices({ paymentHash: 'one' })
    await node.invoices()
    expect(changes).toEqual([])

    answers.invoices = [invoice('one', 'paid'), invoice('two', 'unpaid')]
    await node.invoices({ paymentHash: 'one' })
    expect(changes).toHaveLength(1)

    // The list says the same: nothing new.
    await node.invoices()
    expect(changes).toHaveLength(1)

    answers.invoices.push(invoice('three', 'unpaid'))
    await node.invoices({ paymentHash: 'three' })
    expect(changes).toHaveLength(2)
  })

  test('a read that started before the last one landed did changes nothing', async () => {
    const { answers, changes, node } = setup()
    const slow = Promise.withResolvers<NodeFunds>()

    await node.funds()
    answers.funds = () => slow.promise

    const late = node.funds()

    answers.funds = async () => funds(output('a'))
    await node.funds()
    expect(changes).toHaveLength(1)

    slow.resolve(funds())
    await late
    await node.funds()
    expect(changes).toHaveLength(1)
  })

  test('one payment seen by several kinds of read is one change; the next one is another', async () => {
    const { answers, changes, node } = setup()

    await node.funds()
    await node.invoices()

    answers.funds = async () => funds(output('a'))
    answers.invoices = [invoice('one', 'paid')]
    await node.funds()
    // Every reader reads again for that: the list it last differed from is nobody's any more.
    await node.invoices()
    expect(changes).toHaveLength(1)

    answers.invoices = [invoice('one', 'paid'), invoice('two', 'paid')]
    await node.invoices()
    expect(changes).toHaveLength(2)
  })

  test('what a move announced itself is not announced again', async () => {
    const { answers, changes, node, watch } = setup()

    await node.funds()
    watch.told(SCOPE)
    answers.funds = async () => funds(output('a'))
    await node.funds()
    expect(changes).toEqual([])

    answers.funds = async () => funds(output('a'), output('b'))
    await node.funds()
    expect(changes).toHaveLength(1)
  })

  test('forgotten, starts from its next read', async () => {
    const { answers, changes, node, watch } = setup()

    for (const forget of [
      () => watch.forget(SCOPE),
      () => watch.forgetAccount(SCOPE.accountGroupId),
      () => watch.clear(),
    ]) {
      await node.funds()
      forget()
      const other = funds(output(crypto.randomUUID()))

      answers.funds = async () => other
      await node.funds()
    }

    expect(changes).toEqual([])
  })
})
