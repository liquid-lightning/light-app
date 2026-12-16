import { describe, expect, test } from 'bun:test'

import type { FamilyScope } from '../../../chains/ChainFamilyModule'
import type { LightningWalletSide } from '../../../lightning/chainAdapter'
import { rejectionOf } from '../../../testing/rejection'
import { loadWalletNativeHost } from '../../../testing/walletNativeHost'
import { createKeyedSend } from '../../../wallet/keyedSend'
import type { TransactionNote } from '../../../wallet/types'
import type { LiquidSignedTransfer } from '../application/backends/LiquidWalletBackend'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import type { LiquidAccountRuntime } from '../contract'
import { createLiquidLightningWallet } from './liquidLightningWallet'

const lwk = await loadWalletNativeHost()
const [, testnet] = createBuiltInLiquidChains()
const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const ALICE: FamilyScope<'liquid'> = { accountGroupId: 'account-group:alice', chain: testnet! }
const BOB: FamilyScope<'liquid'> = { accountGroupId: 'account-group:bob', chain: testnet! }
const ISSUED = 'cd'.repeat(32)
const TOP_UP: Parameters<LightningWalletSide<'liquid'>['send']>[1] = {
  amount: '50000',
  assetId: `${testnet!.id}/elip144:${ISSUED}`,
  idempotencyKey: 'top-up-1',
  recipientAddress: 'tex1qnodeaddress',
}

/** The wallet side over the real keyed send, on a runtime recording which account sent what. */
function setup(
  outcomes: {
    sendTransfer?: (onSigned: (signed: LiquidSignedTransfer) => void) => Promise<{ txid: string }>
    rebroadcastTransfer?: (hex: string) => Promise<{ txid: string }>
  } = {},
) {
  const sent: { accountGroupId: string; transfer: unknown }[] = []
  const rebroadcast: string[] = []
  const notes: Record<string, TransactionNote> = {}
  const testnetWollet = new lwk.Wollet(
    lwk.Network.testnet(),
    new lwk.Signer(new lwk.Mnemonic(PHRASE), lwk.Network.testnet()).wpkhSlip77Descriptor(0),
  )
  const runtime = {
    getActivity: async () => ({
      items: [
        { changes: [], feeSats: '0', timestamp: null, txid: 'tx-top-up' },
        { changes: [], feeSats: '0', timestamp: null, txid: 'tx-other' },
      ],
      nextCursor: null,
    }),
    getReceiveAddress: async () => {
      const fresh = testnetWollet.address(undefined)

      return { address: fresh.address().toString(), explicit: 'signing', index: fresh.index() }
    },
    rebroadcastTransfer: async (_input: unknown, hex: string) => {
      rebroadcast.push(hex)

      return outcomes.rebroadcastTransfer?.(hex) ?? { txid: 'tx-1' }
    },
    sendTransfer: async (
      input: { accountGroupId: string },
      transfer: unknown,
      onSigned: (signed: LiquidSignedTransfer) => void,
    ) => {
      sent.push({ accountGroupId: input.accountGroupId, transfer })

      return outcomes.sendTransfer?.(onSigned) ?? { txid: `tx-${sent.length}` }
    },
  } as unknown as LiquidAccountRuntime
  const wallet = createLiquidLightningWallet({
    accounts: { inputOf: accountGroupId => ({ accountGroupId }) as never },
    keyedSend: createKeyedSend({ onLocked: () => () => {} }),
    labels: {
      labelPage: async (_chainId, page) => ({
        ...page,
        items: page.items.map(item =>
          notes[item.txid] ? { ...item, label: notes[item.txid] } : item,
        ),
      }),
      record: async (_chainId, txid, note) => {
        notes[txid] = note
      },
    },
    lwk,
    runtime,
  })

  return { notes, rebroadcast, sent, wallet }
}

describe('the wallet side of a Liquid Lightning account', () => {
  test('a top-up retried with its key sends once', async () => {
    const { sent, wallet } = setup()

    const first = await wallet.send(ALICE, TOP_UP)

    expect(await wallet.send(ALICE, TOP_UP)).toEqual(first)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toEqual({
      accountGroupId: 'account-group:alice',
      transfer: {
        amount: '50000',
        rawAssetId: ISSUED,
        recipientAddress: 'tex1qnodeaddress',
      },
    })
  })

  test('a top-up whose broadcast may have gone out is retried with the same transaction', async () => {
    const { rebroadcast, sent, wallet } = setup({
      sendTransfer: async onSigned => {
        onSigned({ hex: 'signed-hex', txid: 'tx-signed' })

        throw new Error('connection reset')
      },
      rebroadcastTransfer: async () => ({ txid: 'tx-signed' }),
    })

    await rejectionOf(wallet.send(ALICE, TOP_UP))

    expect(await wallet.send(ALICE, TOP_UP)).toEqual({ txid: 'tx-signed' })
    expect(sent).toHaveLength(1)
    expect(rebroadcast).toEqual(['signed-hex'])
  })

  test('one key in two accounts sends from each account', async () => {
    const { sent, wallet } = setup()

    await wallet.send(ALICE, TOP_UP)
    await wallet.send(BOB, TOP_UP)

    expect(sent.map(({ accountGroupId }) => accountGroupId)).toEqual([
      'account-group:alice',
      'account-group:bob',
    ])
  })

  test('the node pays a fresh receive address in its unconfidential form', async () => {
    const { wallet } = setup()
    const address = new lwk.Address(await wallet.receiveAddress(ALICE))

    expect(address.isBlinded()).toBe(false)
    expect(address.toString()).not.toBe('signing')
  })

  test('a withdrawal paid into the wallet shows with its Lightning label', async () => {
    const { wallet } = setup()

    await wallet.label(testnet!, 'tx-top-up', 'withdraw')

    expect((await wallet.activityPage(ALICE, null, null)).items).toEqual([
      {
        changes: [],
        fee: '0',
        label: { action: 'withdraw', origin: 'lightning' },
        timestamp: null,
        txid: 'tx-top-up',
      },
      { changes: [], fee: '0', timestamp: null, txid: 'tx-other' },
    ])
  })
})
