import { describe, expect, test } from 'bun:test'

import { loadWalletNativeHost } from '../../../../../testing/walletNativeHost'
import type { LiquidChainRecord } from '../../../chains/LiquidChainRecord'
import { LIQUID_TESTNET_CHAIN_ID } from '../../../domain/LiquidChain'
import { createAssetMetadataResolver } from '../wallet/resolveAssetMetadata'
import { createInlineScanClient } from './createInlineScanClient'

const lwk = await loadWalletNativeHost()

const silent = {
  debug() {},
  error() {},
  event() {},
  info() {},
  warn() {},
  child() {
    return silent
  },
}

const testnet = {
  family: 'liquid',
  id: LIQUID_TESTNET_CHAIN_ID,
  name: 'Liquid Testnet',
  settings: {
    backend: { concurrency: 4, timeout: 60, url: 'https://blockstream.info/liquidtestnet/api' },
    network: 'testnet',
  },
} as LiquidChainRecord

// A wallet with no history: the abandon wallet's history takes Esplora minutes to scan.
const descriptor = new lwk.Signer(
  lwk.Mnemonic.fromEntropy(new Uint8Array(16).fill(0x5a)),
  lwk.Network.testnet(),
)
  .wpkhSlip77Descriptor(0)
  .toString()

function client() {
  return createInlineScanClient({
    clock: { now: () => Date.now() },
    logger: silent,
    lwk,
    metadataResolver: createAssetMetadataResolver({ http: { fetch }, logger: silent, lwk }),
  })
}

describe('activity of a wallet the client has not scanned', () => {
  test('is an empty page that says so', async () => {
    expect(
      await client().readActivity({
        chain: testnet,
        cursor: null,
        descriptor,
        limit: 25,
        rawAssetId: null,
      }),
    ).toEqual({ isScanned: false, items: [], nextCursor: null })
  })

  test('still says so once its first scan failed', async () => {
    const scanner = client()
    const chain = {
      ...testnet,
      settings: {
        ...testnet.settings,
        backend: { concurrency: 1, timeout: 1, url: 'http://127.0.0.1:1' },
      },
    } satisfies LiquidChainRecord

    expect(await scanner.scanAndRead({ chain, descriptor }).catch(() => 'failed')).toBe('failed')
    expect(
      await scanner.readActivity({ chain, cursor: null, descriptor, limit: 25, rawAssetId: null }),
    ).toEqual({ isScanned: false, items: [], nextCursor: null })
  })
})

describe.if(process.env.WALLET_NATIVE_NETWORK_TESTS === '1')('a testnet scan', () => {
  test('reads the balances and pages the activity of the scanned wallet', async () => {
    const scanner = client()
    const { assets, utxos } = await scanner.scanAndRead({ chain: testnet, descriptor })
    const policyAsset = lwk.Network.testnet().policyAsset()

    expect(assets).toMatchObject([{ amountSats: '0', isNative: true, rawAssetId: policyAsset }])
    expect(utxos).toEqual([])

    const page = await scanner.readActivity({
      chain: testnet,
      cursor: null,
      descriptor,
      limit: 2,
      rawAssetId: null,
    })
    expect(page).toEqual({ isScanned: true, items: [], nextCursor: null })
  }, 180_000)

  test('a fresh scan gives an update the caller applies to its own wallet', async () => {
    const { update } = await client().scan({ chain: testnet, descriptor })
    const wollet = new lwk.Wollet(lwk.Network.testnet(), new lwk.WolletDescriptor(descriptor))

    if (update) wollet.applyUpdate(update)

    expect(wollet.tip().height()).toBeGreaterThan(0)
  }, 180_000)
})
