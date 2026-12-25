import { describe, expect, test } from 'bun:test'

import type { FamilyScope } from '../../../chains/ChainFamilyModule'
import type { LightningWalletSide } from '../../../lightning/chainAdapter'
import { loadWalletNativeHost } from '../../../testing/walletNativeHost'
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
const ISSUED = 'cd'.repeat(32)
const TOP_UP: Parameters<LightningWalletSide<'liquid'>['send']>[1] = {
  amount: '50000',
  assetId: `${testnet!.id}/elip144:${ISSUED}`,
  recipientAddress: 'tex1qnodeaddress',
}

/** The wallet side on a runtime recording which account sent what. */
function setup() {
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
      isScanned: true,
      nextCursor: null,
    }),
    getReceiveAddress: async () => {
      const fresh = testnetWollet.address(undefined)

      return { address: fresh.address().toString(), explicit: 'signing', index: fresh.index() }
    },
    rebroadcastTransfer: async (_input: unknown, hex: string) => {
      rebroadcast.push(hex)

      return { txid: 'tx-1' }
    },
    sendTransfer: async (
      input: { accountGroupId: string },
      transfer: unknown,
      onSigned: (signed: LiquidSignedTransfer) => void | Promise<void>,
    ) => {
      await onSigned({ hex: 'signed-hex', txid: 'tx-1' })
      sent.push({ accountGroupId: input.accountGroupId, transfer })

      return { txid: 'tx-1' }
    },
  } as unknown as LiquidAccountRuntime
  const wallet = createLiquidLightningWallet({
    accounts: { inputOf: accountGroupId => ({ accountGroupId }) as never },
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
  test('a top-up hands over its signed transaction, which goes out again as is', async () => {
    const { rebroadcast, sent, wallet } = setup()
    const signed: LiquidSignedTransfer[] = []

    await wallet.send(ALICE, TOP_UP, async transaction => {
      signed.push(transaction)
    })
    await wallet.broadcast(ALICE, signed[0]!)

    expect(sent).toEqual([
      {
        accountGroupId: 'account-group:alice',
        transfer: {
          amount: '50000',
          rawAssetId: ISSUED,
          recipientAddress: 'tex1qnodeaddress',
        },
      },
    ])
    expect(rebroadcast).toEqual(['signed-hex'])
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
