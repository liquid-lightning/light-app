import { describe, expect, test } from 'bun:test'

import { loadWalletNativeHost } from '../../../../../testing/walletNativeHost'
import type { LiquidWalletAccount } from '../../../application/backends/LiquidWalletBackend'
import {
  getWalletAddress,
  getWalletReceiveAddress,
  getWalletSigningAddress,
} from './getReceiveAddress'

const lwk = await loadWalletNativeHost()

const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'

function account(): LiquidWalletAccount {
  const network = lwk.Network.testnet()
  const signer = new lwk.Signer(new lwk.Mnemonic(PHRASE), network)
  const wollet = new lwk.Wollet(network, signer.wpkhSlip77Descriptor(0))

  return { implementation: { lwk, wollet } } as unknown as LiquidWalletAccount
}

describe('the signing address the contract flow is funded from', () => {
  test('is fixed at the first index, where the receive address moves along', () => {
    expect(getWalletSigningAddress(account()).index).toBe(0)
  })

  test('answers with the same address twice, blinded and unblinded', () => {
    const { address, explicit } = getWalletSigningAddress(account())
    const blinded = new lwk.Address(address)
    const open = new lwk.Address(explicit)

    expect(blinded.isBlinded()).toBe(true)
    expect(open.isBlinded()).toBe(false)
    expect(open.scriptPubkey().toString()).toBe(blinded.scriptPubkey().toString())
  })

  test('so the unblinded form is not the blinded one', () => {
    const { address, explicit } = getWalletSigningAddress(account())

    expect(explicit).not.toBe(address)
  })

  test('and it is the first index whatever the receive address is doing', () => {
    const shared = account()
    const pinned = getWalletSigningAddress(shared)

    expect(pinned.index).toBe(0)
    expect(getWalletReceiveAddress(shared).index).toBe(0)
  })
})

describe('an address requested by index', () => {
  test('at index 0 is the signing address', () => {
    const shared = account()
    const signing = getWalletSigningAddress(shared)
    const requested = getWalletAddress(shared, 0)

    expect(requested.address).toBe(signing.address)
    expect(requested.explicit).toBe(signing.explicit)
  })

  test('at another index is another blinded address', () => {
    const shared = account()
    const first = getWalletAddress(shared, 0)
    const other = getWalletAddress(shared, 3)

    expect(other.address).not.toBe(first.address)
    expect(new lwk.Address(other.address).isBlinded()).toBe(true)
  })

  test('comes with its unblinded form on the same script', () => {
    const { address, explicit } = getWalletAddress(account(), 3)
    const open = new lwk.Address(explicit)

    expect(open.isBlinded()).toBe(false)
    expect(open.scriptPubkey().toString()).toBe(new lwk.Address(address).scriptPubkey().toString())
  })
})
