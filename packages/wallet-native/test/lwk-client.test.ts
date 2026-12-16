// Mirrors the extension's blockchain-backend adapters
// (apps/extension/src/core/chains/liquid/adapters/lwk/createLwkBlockchainClient.ts,
// sync-worker/liquidScanCore.ts, wallet/{sentTransactions,resolveAssetMetadata}.ts).
// The network cases run only with WALLET_NATIVE_NETWORK_TESTS=1.

import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'

import { ABANDON, FUNDING_TX_HEX } from './fixtures'
import {
  ContractHash,
  EsploraClientBuilder,
  LwkError,
  Mnemonic,
  Network,
  OutPoint,
  Signer,
  Transaction,
  Update,
  WaterfallsClientBuilder,
  Wollet,
  WolletDescriptor,
  assetIdFromIssuance,
  type NetworkLike,
} from './generated'

const ONLINE = process.env.WALLET_NATIVE_NETWORK_TESTS === '1'
const TESTNET_ESPLORA = 'https://blockstream.info/liquidtestnet/api'
const TESTNET_WATERFALLS = 'https://waterfalls.liquidwebwallet.org/liquidtestnet/api'
const USDT = 'ce091c998b83c78bb71a632313ba3760f1763d9cfcffae02258ffa9865a37bd2'

type Backend = {
  concurrency?: number
  headers?: { name: string; value: string }[]
  timeout?: number
  url: string
  utxoOnly?: boolean
  waterfalls?: boolean
}

/** The adapter's createLwkBlockchainClient. */
function createBlockchainClient(network: NetworkLike, backend: Backend) {
  const configure = <B extends EsploraClientBuilder | WaterfallsClientBuilder>(initial: B): B => {
    let builder = initial
      .concurrency(backend.concurrency ?? 2)
      .header('Cache-Control', 'no-cache') as B
    if (backend.timeout !== undefined) builder = builder.timeout(backend.timeout) as B
    for (const header of backend.headers ?? [])
      builder = builder.header(header.name, header.value) as B
    return builder
  }
  return backend.waterfalls
    ? configure(
        new WaterfallsClientBuilder(network, backend.url).utxoOnly(backend.utxoOnly === true),
      ).build()
    : configure(new EsploraClientBuilder(network, backend.url)).build()
}

const abandonTestnetDescriptor = () =>
  new Signer(new Mnemonic(ABANDON), Network.testnet()).wpkhSlip77Descriptor(0).toString()

describe('createLwkBlockchainClient.ts', () => {
  test('refuses a backend header or timeout the HTTP client cannot send', () => {
    const network = Network.testnet()
    const failure = (backend: Backend) => {
      try {
        createBlockchainClient(network, backend)
      } catch (error) {
        return LwkError.Generic.instanceOf(error) ? error.inner.msg : String(error)
      }
      return undefined
    }

    expect(
      failure({
        headers: [{ name: 'Authorization', value: 'Bearer token' }],
        timeout: 30,
        url: TESTNET_ESPLORA,
      }),
    ).toBeUndefined()
    expect(
      failure({ timeout: 30, url: TESTNET_WATERFALLS, utxoOnly: true, waterfalls: true }),
    ).toBeUndefined()
    expect(
      failure({ headers: [{ name: 'Bad Header', value: 'x' }], url: TESTNET_ESPLORA }),
    ).toContain('Invalid HTTP header name')
    expect(
      failure({ headers: [{ name: 'X-Ok', value: 'line\nbreak' }], url: TESTNET_ESPLORA }),
    ).toContain('Invalid value')
    expect(failure({ timeout: 256, url: TESTNET_ESPLORA, waterfalls: true })).toContain('0..=255')
  })
})

describe.skipIf(!ONLINE)('Liquid testnet backends', () => {
  test('sync-worker/liquidScanCore.ts: an Esplora scan serialized by the worker restores the wallet', async () => {
    const network = Network.testnet()
    // A wallet with no history: the abandon wallet's history takes Esplora minutes to scan.
    const descriptor = new Signer(Mnemonic.fromEntropy(new Uint8Array(16).fill(0x5a)), network)
      .wpkhSlip77Descriptor(0)
      .toString()
    const client = createBlockchainClient(network, {
      concurrency: 4,
      timeout: 60,
      url: TESTNET_ESPLORA,
    })

    // scanFresh(): a throwaway wollet scans and only the update bytes leave the worker.
    const scanner = new Wollet(network, new WolletDescriptor(descriptor))
    const update = await client.fullScan(scanner)
    expect(update).toBeDefined()
    const bytes = update!.serialize()

    // syncAccount(): the account wallet applies the bytes.
    const account = new Wollet(network, new WolletDescriptor(descriptor))
    account.applyUpdate(new Update(bytes))
    expect(account.tip().height()).toBeGreaterThan(0)
    // Scanning reads the wollet; only applying the update changes it.
    expect(scanner.tip().height()).toBe(0)
    expect(account.transactions()).toEqual([])

    const tip = await client.tip()
    expect(tip.height()).toBeGreaterThanOrEqual(account.tip().height())
    expect(tip.blockHash()).toMatch(/^[0-9a-f]{64}$/)
  }, 180_000)

  test('createLwkBlockchainClient.ts: Waterfalls and Esplora agree on the chain tip', async () => {
    const network = Network.testnet()
    const waterfalls = createBlockchainClient(network, {
      timeout: 60,
      url: TESTNET_WATERFALLS,
      waterfalls: true,
    })
    const esplora = createBlockchainClient(network, { timeout: 60, url: TESTNET_ESPLORA })
    const [left, right] = await Promise.all([waterfalls.tip(), esplora.tip()])

    expect(Math.abs(left.height() - right.height())).toBeLessThanOrEqual(2)
  }, 60_000)

  // Gap: the adapter builds a UTXO-only Waterfalls client when backend.utxoOnly is set, but
  // Wollet's constructor cannot create the UTXO-only wollet such a client requires, so the
  // scan fails with LwkError.Generic "UtxoOnlyIncompatible".
  test.failing(
    'createLwkBlockchainClient.ts: scans a wallet through a UTXO-only Waterfalls backend',
    async () => {
      const network = Network.testnet()
      const client = createBlockchainClient(network, {
        timeout: 60,
        url: TESTNET_WATERFALLS,
        utxoOnly: true,
        waterfalls: true,
      })
      const wollet = new Wollet(network, new WolletDescriptor(abandonTestnetDescriptor()))

      expect(await client.fullScan(wollet)).toBeDefined()
    },
    120_000,
  )

  test('wallet/sentTransactions.ts: a refused broadcast reports the HTTP status and the node reason', async () => {
    const client = createBlockchainClient(Network.testnet(), { timeout: 60, url: TESTNET_ESPLORA })
    // A regtest transaction spends nothing that exists on testnet.
    let error: unknown
    try {
      await client.broadcast(Transaction.fromString(FUNDING_TX_HEX))
    } catch (caught) {
      error = caught
    }

    expect(LwkError.EsploraHttp.instanceOf(error)).toBe(true)
    if (!LwkError.EsploraHttp.instanceOf(error)) return
    expect(error.inner.status).toBe(400)
    expect(error.inner.body).toBeTruthy()
  }, 60_000)

  test('wallet/resolveAssetMetadata.ts: the registry entry of Liquid USDt commits to its asset id', async () => {
    const response = await fetch(`https://assets.blockstream.info/${USDT}`, {
      signal: AbortSignal.timeout(30_000),
    })
    const entry = (await response.json()) as {
      contract: Record<string, unknown>
      issuance_prevout: { txid: string; vout: number }
    }
    const sorted = (value: unknown): unknown =>
      value !== null && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(
            Object.entries(value)
              .toSorted(([a], [b]) => (a < b ? -1 : 1))
              .map(([k, v]) => [k, sorted(v)]),
          )
        : value
    const contractHash = ContractHash.fromBytes(
      createHash('sha256')
        .update(JSON.stringify(sorted(entry.contract)))
        .digest(),
    )
    const prevout = new OutPoint(`${entry.issuance_prevout.txid}:${entry.issuance_prevout.vout}`)

    expect(assetIdFromIssuance(prevout, contractHash)).toBe(USDT)
  }, 60_000)
})
