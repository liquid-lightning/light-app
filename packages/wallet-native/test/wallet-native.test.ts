// Runs the generated TypeScript API against the host build of the library
// (through @ubjs/node), the way the app's adapters call it.

import { describe, expect, test } from 'bun:test'

import {
  Address,
  DerivationPath,
  LwkError,
  Mnemonic,
  Network,
  Signer,
  SmplxProgram,
  SmplxSigner,
  Update,
  WaterfallsClientBuilder,
  Wollet,
  smplxProgramAbi,
  smplxSdkVersion,
} from './generated'

const ABANDON =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const FIRST_ADDRESS =
  'tlq1qq2xvpcvfup5j8zscjq05u2wxxjcyewk7979f3mmz5l7uw5pqmx6xf5xy50hsn6vhkm5euwt72x878eq6zxx2z58hd7zrsg9qn'
const TESTNET_WATERFALLS = 'https://waterfalls.liquidwebwallet.org/liquidtestnet/api'

const abandonWollet = () => {
  const network = Network.testnet()
  const signer = new Signer(new Mnemonic(ABANDON), network)
  return { network, signer, wollet: new Wollet(network, signer.wpkhSlip77Descriptor(0)) }
}

describe('lwk', () => {
  test('derives the abandon wallet and its first receive address', () => {
    const { signer, wollet } = abandonWollet()

    expect(signer.fingerprint()).toBe('73c5da0a')
    expect(wollet.address(0).address().toString()).toBe(FIRST_ADDRESS)
    expect(wollet.address(undefined).index()).toBe(0)
  })

  test('checks the network when parsing an address', () => {
    expect(Address.parse(FIRST_ADDRESS, Network.testnet()).toString()).toBe(FIRST_ADDRESS)
    expect(() => Address.parse(FIRST_ADDRESS, Network.mainnet())).toThrow()
  })

  test('reports caller errors as LwkError', () => {
    let caught: unknown
    try {
      new Mnemonic('abandon abandon')
    } catch (error) {
      caught = error
    }
    expect(LwkError.instanceOf(caught)).toBe(true)
  })

  test('signs a message off the calling thread, deterministically', async () => {
    const { signer } = abandonWollet()
    const path = new DerivationPath("m/84'/1'/0'/0/0")

    const [first, second] = await Promise.all([
      signer.signMessage('lightspear', path),
      signer.signMessage('lightspear', path),
    ])
    expect(first).toBe(second)
    expect(first.length).toBeGreaterThan(0)
  })

  test.skipIf(process.env.WALLET_NATIVE_NETWORK_TESTS !== '1')(
    'scans the abandon wallet on testnet and round-trips the update',
    async () => {
      const { network, wollet } = abandonWollet()
      const client = new WaterfallsClientBuilder(network, TESTNET_WATERFALLS).build()

      const update = await client.fullScan(wollet)
      expect(update).toBeDefined()
      wollet.applyUpdate(new Update(update!.serialize()))

      // The faucet-funded abandon wallet has history; its exact balances move.
      expect(wollet.tip().height()).toBeGreaterThan(0)
      expect(wollet.transactions().length).toBeGreaterThan(0)
      expect(wollet.balance().size).toBeGreaterThan(0)
    },
    120_000,
  )
})

describe('smplx', () => {
  test('compiles a program and reads its ABI', async () => {
    const program = new SmplxProgram('fn main() { }', undefined, undefined, undefined)

    expect(await program.cmr()).toMatch(/^[0-9a-f]{64}$/)
    expect(await program.trAddress('liquidtestnet')).toMatch(/^tex1/)
    expect(JSON.parse(await smplxProgramAbi('fn main() { }'))).toBeObject()
  })

  test('derives the signer blinding key and reports the SDK version', () => {
    const signer = new SmplxSigner(ABANDON, 'liquidtestnet')

    expect(signer.blindingPublicKey()).toMatch(/^0[23][0-9a-f]{64}$/)
    expect(smplxSdkVersion()).toBe('0.3.1')
  })
})
