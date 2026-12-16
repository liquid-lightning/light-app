import { describe, expect, test } from 'bun:test'

import { createLocalRootKeyManagerState } from '../../../../../key-manager/state/local-root'
import type { Logger } from '../../../../../ports'
import { loadWalletNativeHost } from '../../../../../testing/walletNativeHost'
import { createBuiltInLiquidChains } from '../../../chains/createBuiltInLiquidChains'
import type { LiquidChainRecord } from '../../../chains/LiquidChainRecord'
import { LIQUID_DESCRIPTOR_FORMATS, LIQUID_DESCRIPTOR_TYPES } from '../../../domain/LiquidRpc'
import { LIQUID_SIGN_MESSAGE_PROTOCOLS } from '../../../domain/message/types'
import { getLwkImplementation } from './getLwkImplementation'
import { getWalletDescriptorEntries } from './getWalletDescriptor'
import { createLwkLiquidAccount } from './resolveAccount'
import { signMessage } from './signMessage'

const lwk = await loadWalletNativeHost()
const [mainnet, testnet] = createBuiltInLiquidChains()

const ABANDON =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
/** The abandon wallet's testnet descriptor as account group 0 has always had it. */
const ACCOUNT_0_TESTNET_DESCRIPTOR =
  "ct(slip77(9c8e4f05c7711a98c838be228bcb84924d4570ca53f35fa1c793e58841d47023),elwpkh([73c5da0a/84'/1'/0']tpubDC8msFGeGuwnKG9Upg7DM2b4DaRqg3CUZa5g8v2SRQ6K4NSkxUgd7HsL2XVWbVm39yBA4LAxysQAm397zwQSQoQgewGiYZqrA9DsP4zbQ1M/<0;1>/*))#2e4n992d"
const SLIP77_PREFIX = 'ct(slip77(9c8e4f05c7711a98c838be228bcb84924d4570ca53f35fa1c793e58841d47023),'

const keyManagerState = createLocalRootKeyManagerState(
  { seedMaterial: ABANDON },
  { clock: { now: () => 1 }, crypto: globalThis.crypto },
)
const dependencies = {
  accountRegistry: () => {
    throw new Error('Not recorded in these tests.')
  },
  logger: { debug: () => {}, error: () => {} } as unknown as Logger,
  lwk,
}

const accountAt = (chain: LiquidChainRecord, accountGroupIndex: number) =>
  createLwkLiquidAccount(dependencies, { accountGroupIndex, chain, keyManagerState })

/** The key origin and xpub of a descriptor's `elwpkh(...)` key. */
const keyOf = (descriptor: string) => /elwpkh\((\[[^\]]+\][^/]+)\//.exec(descriptor)![1]!

describe('account group numbering', () => {
  test("account group 0 keeps the wallet's first BIP-84 account descriptor", async () => {
    expect((await accountAt(testnet!, 0)).descriptor).toBe(ACCOUNT_0_TESTNET_DESCRIPTOR)
  })

  test("account group N derives m/84'/coin'/N' of the wallet's own phrase", async () => {
    for (const [chain, coin] of [
      [testnet!, 1],
      [mainnet!, 1776],
    ] as const) {
      const account0 = await accountAt(chain, 0)
      const account2 = await accountAt(chain, 2)

      expect(keyOf(account0.descriptor)).toStartWith(`[73c5da0a/84'/${coin}'/0']`)
      expect(keyOf(account2.descriptor)).toStartWith(`[73c5da0a/84'/${coin}'/2']`)
      expect(keyOf(account2.descriptor)).not.toBe(keyOf(account0.descriptor))
      // Every account shares the wallet's SLIP-77 master blinding key.
      expect(account2.descriptor.slice(0, SLIP77_PREFIX.length)).toBe(
        account0.descriptor.slice(0, SLIP77_PREFIX.length),
      )
      expect(account2.dwid).not.toBe(account0.dwid)
    }
  })

  test("discloses each account's own key origin and xpub to a dapp", async () => {
    const disclosed = async (accountGroupIndex: number) => {
      const [entry] = await getWalletDescriptorEntries(
        await accountAt(testnet!, accountGroupIndex),
        {
          descriptorFormat: [{ format: LIQUID_DESCRIPTOR_FORMATS.BIP380_BIP389_MULTIPATH }],
          descriptorType: LIQUID_DESCRIPTOR_TYPES.PUBLIC_WALLET_DESCRIPTOR,
        },
      )

      return entry?.descriptor
    }

    expect(await disclosed(0)).toStartWith(
      'elwpkh([73c5da0a/84h/1h/0h]tpubDC8msFGeGuwnKG9Upg7DM2b4DaRqg3CUZa5g8v2SRQ6K4NSkxUgd7HsL2XVWbVm39yBA4LAxysQAm397zwQSQoQgewGiYZqrA9DsP4zbQ1M/<0;1>/*)#',
    )
    expect(await disclosed(1)).toStartWith('elwpkh([73c5da0a/84h/1h/1h]tpub')
    expect(await disclosed(1)).toContain(
      keyOf((await accountAt(testnet!, 1)).descriptor).split(']')[1],
    )
  })

  test("signs a message of account group N with its own address's key", async () => {
    const account = await accountAt(testnet!, 1)
    const address = getLwkImplementation(account).wollet.address(0).address().toString()
    const message = 'Lightspear sign-in'

    const signed = await signMessage(account, {
      address,
      message,
      protocol: LIQUID_SIGN_MESSAGE_PROTOCOLS.ECDSA,
    })
    const expected = Buffer.from(
      await new lwk.Signer(new lwk.Mnemonic(ABANDON), lwk.Network.testnet()).signMessage(
        message,
        new lwk.DerivationPath("m/84'/1'/1'/0/0"),
      ),
      'base64',
    )

    expect(signed.signature.slice(0, 128)).toBe(expected.subarray(1).toString('hex'))
  })
})
