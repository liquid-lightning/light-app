import { describe, expect, test } from 'bun:test'

import type { SendTransferInput } from '../../../accounts/types'
import type { LightningScope } from '../../../lightning/contract'
import { rejectionOf } from '../../../testing/rejection'
import { loadWalletNativeHost } from '../../../testing/walletNativeHost'
import type { LiquidSignedTransfer } from '../application/backends/LiquidWalletBackend'
import type { TransactionNote } from '../application/signedHold'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import type { LiquidChainGroup } from '../contract'
import { createLiquidKeyedSend } from '../services/wallet'
import { createLiquidLightningWallet } from './liquidLightningWallet'

const lwk = await loadWalletNativeHost()
const [, testnet] = createBuiltInLiquidChains()
const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const ALICE: LightningScope = { accountGroupId: 'account-group:alice', chainId: testnet!.id }
const BOB: LightningScope = { accountGroupId: 'account-group:bob', chainId: testnet!.id }
const TOP_UP: SendTransferInput = {
  amount: '50000',
  idempotencyKey: 'top-up-1',
  recipientAddress: 'tex1qnodeaddress',
}

/** The wallet side over the real keyed send, on a runtime recording which account sent what. */
function setup(
  runtime: {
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
  const chainGroup = {
    accountRuntime: {
      getActivity: async () => ({
        items: [{ txid: 'tx-top-up' }, { txid: 'tx-other' }],
        nextCursor: null,
      }),
      getReceiveAddress: async () => {
        const fresh = testnetWollet.address(undefined)

        return { address: fresh.address().toString(), explicit: 'signing', index: fresh.index() }
      },
      rebroadcastTransfer: async (_input: unknown, hex: string) => {
        rebroadcast.push(hex)

        return runtime.rebroadcastTransfer?.(hex) ?? { txid: 'tx-1' }
      },
      sendTransfer: async (
        input: { accountGroupId: string },
        transfer: unknown,
        onSigned: (signed: LiquidSignedTransfer) => void,
      ) => {
        sent.push({ accountGroupId: input.accountGroupId, transfer })

        return runtime.sendTransfer?.(onSigned) ?? { txid: `tx-${sent.length}` }
      },
    },
  } as unknown as LiquidChainGroup
  const wallet = createLiquidLightningWallet({
    accounts: { inputOf: accountGroupId => ({ accountGroupId }) as never },
    chainGroup,
    keyedSend: createLiquidKeyedSend({ chainGroup, onLocked: () => () => {} }),
    labels: {
      read: async () => notes,
      record: async (txid, note) => {
        notes[txid] = note
      },
    },
    lwk,
  })

  return { notes, rebroadcast, sent, wallet }
}

describe('the wallet side of a Liquid Lightning account', () => {
  test('a top-up retried with its key sends once', async () => {
    const { sent, wallet } = setup()

    const first = await wallet.send(ALICE, testnet!, TOP_UP)

    expect(await wallet.send(ALICE, testnet!, TOP_UP)).toEqual(first)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toEqual({
      accountGroupId: 'account-group:alice',
      transfer: {
        amount: '50000',
        idempotencyKey: 'top-up-1',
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

    await rejectionOf(wallet.send(ALICE, testnet!, TOP_UP))

    expect(await wallet.send(ALICE, testnet!, TOP_UP)).toEqual({ txid: 'tx-signed' })
    expect(sent).toHaveLength(1)
    expect(rebroadcast).toEqual(['signed-hex'])
  })

  test('one key in two accounts sends from each account', async () => {
    const { sent, wallet } = setup()

    await wallet.send(ALICE, testnet!, TOP_UP)
    await wallet.send(BOB, testnet!, TOP_UP)

    expect(sent.map(({ accountGroupId }) => accountGroupId)).toEqual([
      'account-group:alice',
      'account-group:bob',
    ])
  })

  test('the node pays a fresh receive address in its unconfidential form', async () => {
    const { wallet } = setup()
    const address = new lwk.Address(await wallet.receiveAddress(ALICE, testnet!))

    expect(address.isBlinded()).toBe(false)
    expect(address.toString()).not.toBe('signing')
  })

  test('a withdrawal paid into the wallet shows with its Lightning label', async () => {
    const { wallet } = setup()

    await wallet.label('tx-top-up', 'withdraw')

    expect((await wallet.activityPage(ALICE, testnet!, null, null)).items).toEqual([
      { label: { action: 'withdraw', origin: 'lightning' }, txid: 'tx-top-up' },
      { txid: 'tx-other' },
    ] as never)
  })
})
