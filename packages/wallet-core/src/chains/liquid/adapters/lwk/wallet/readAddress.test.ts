import { describe, expect, test } from 'bun:test'

import { loadWalletNativeHost } from '../../../../../testing/walletNativeHost'
import { addressReader } from './readAddress'

const lwk = await loadWalletNativeHost()

const MNEMONIC =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const SIGNER = new lwk.SmplxSigner(MNEMONIC, 'liquidtestnet')
const readAddress = addressReader(lwk, lwk.Network.testnet())

describe('reading an address an output pays', () => {
  test("gives a confidential address's script and the blinding key the address carries", () => {
    expect(readAddress(SIGNER.confidentialAddress())).toEqual({
      blindingPublicKeyHex: SIGNER.blindingPublicKey(),
      scriptPubKeyHex: SIGNER.scriptPubkeyHex(),
    })
  })

  test("gives an explicit address's script and no key", () => {
    expect(readAddress(SIGNER.address())).toEqual({ scriptPubKeyHex: SIGNER.scriptPubkeyHex() })
  })

  test('refuses an address of another network', () => {
    const mainnet = new lwk.SmplxSigner(MNEMONIC, 'liquid')

    expect(() => readAddress(mainnet.confidentialAddress())).toThrow()
  })
})
