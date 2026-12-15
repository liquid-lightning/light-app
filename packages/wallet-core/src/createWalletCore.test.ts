import { describe, expect, test } from 'bun:test'

import type { NetworkLike, TransactionLike, UpdateLike, WolletLike } from '@repo/liquid-native'
import type { Logger } from '@repo/logger'
import { LIQUID_REGTEST_CHAIN_ID } from '@repo/wallet-rpc'

import { pendingTransfersStorageKey } from './accounts/pending-transfers/pendingTransfersStore'
import { TransactionRefusedError } from './chains/liquid/adapters/lwk/wallet/sentTransactions'
import { createCustomLiquidChainRecord } from './chains/liquid/chains/createBuiltInLiquidChains'
import {
  LIQUID_MAINNET_CHAIN_ID,
  LIQUID_TESTNET_CHAIN_ID,
} from './chains/liquid/domain/LiquidChain'
import { createWalletCore } from './createWalletCore'
import { createFakeLightning, fakeNodeSecret } from './lightning/testing/createFakeLightning'
import type { LiquidNative, WalletEventName } from './ports'
import { loadLiquidNativeHost } from './testing/liquidNativeHost'
import {
  bunCryptoPort,
  createManualClock,
  createMemoryKeyValueStore,
  createMemorySecureKeyStore,
} from './testing/memoryPorts'
import { rejectionOf } from './testing/rejection'
import { SECURE_VAULT_STORAGE_PREFIX } from './vault/records'
import { WALLET_RPC_ERROR_CODES, WALLET_RPC_ERROR_REASONS } from './wallet-rpc/errors'

/** The parts of `packages/liquid-native/test/fixtures.ts` this scenario uses. */
type ScenarioFixtures = {
  ABANDON: string
  ABANDON_SLIP77: string
  FUNDING_HEIGHT: number
  FUNDING_TIME: number
  craftUpdate(
    wollet: WolletLike,
    slip77Master: string,
    confirmed: { tx: TransactionLike; height: number; timestamp: number }[],
  ): UpdateLike
  foreignAddress(network: NetworkLike, index?: number): { toString(): string }
  fundedRegtestWallet(): { funding: TransactionLike; network: NetworkLike; wollet: WolletLike }
}

const host = await loadLiquidNativeHost()
// Loaded at runtime like the host bindings: the fixtures import the gitignored generated module.
const fixtures = (await import(
  new URL('../../liquid-native/test/fixtures.ts', import.meta.url).href
)) as ScenarioFixtures

const silent: Logger = {
  child: () => silent,
  debug() {},
  error() {},
  event() {},
  info() {},
  warn() {},
}

/**
 * The host LWK module with an offline regtest chain behind its Esplora client: every scan finds
 * the abandon wallet's funding transaction, and broadcasts are recorded instead of sent (failing
 * as `failNextBroadcast` says, once recorded). Each scan takes a few milliseconds so overlapping
 * scans of one wallet would be seen.
 */
function offlineRegtestLwk() {
  const funded = fixtures.fundedRegtestWallet()
  const broadcasts: string[] = []
  const broadcastFailures: unknown[] = []
  const scanning = new Map<string, number>()
  let mostConcurrentScansOfOneWallet = 0

  class OfflineEsploraClient {
    async fullScan(wollet: WolletLike): Promise<UpdateLike | undefined> {
      const wallet = wollet.dwid()
      const concurrent = (scanning.get(wallet) ?? 0) + 1

      scanning.set(wallet, concurrent)
      mostConcurrentScansOfOneWallet = Math.max(mostConcurrentScansOfOneWallet, concurrent)
      // A real delay: the work that would overlap this scan (vault writes, native calls) runs on
      // its own schedule, so no fake timer could hold the scan open for it.
      await Bun.sleep(5)
      scanning.set(wallet, scanning.get(wallet)! - 1)

      if (wollet.tip().height() > 0) return undefined

      return fixtures.craftUpdate(wollet, fixtures.ABANDON_SLIP77, [
        { height: fixtures.FUNDING_HEIGHT, timestamp: fixtures.FUNDING_TIME, tx: funded.funding },
      ])
    }

    async broadcast(tx: TransactionLike) {
      broadcasts.push(tx.toString())

      if (broadcastFailures.length > 0) throw broadcastFailures.shift()

      return tx.txid()
    }
  }

  class OfflineEsploraClientBuilder {
    build() {
      return new OfflineEsploraClient()
    }
    concurrency() {
      return this
    }
    header() {
      return this
    }
    timeout() {
      return this
    }
  }

  return {
    broadcasts,
    failNextBroadcast: (error: unknown) => {
      broadcastFailures.push(error)
    },
    funded,
    lwk: { ...host, EsploraClientBuilder: OfflineEsploraClientBuilder } as unknown as LiquidNative,
    mostConcurrentScansOfOneWallet: () => mostConcurrentScansOfOneWallet,
  }
}

/** A regtest node's Esplora backend, which only tells its genesis block (Elements regtest). */
const REGTEST_BACKEND_URL = 'http://regtest.test'
const REGTEST_GENESIS_HASH = '00902a6b70c2ca83b5d9c815d96a0e2f4202179316970d14ea1847dae5b1ca21'

// Nothing else listens, so fee estimates fall back to the default rate at once.
const regtestHttp = {
  fetch: (async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : input.toString()

    if (url === `${REGTEST_BACKEND_URL}/block-height/0`) {
      return new Response(REGTEST_GENESIS_HASH)
    }

    throw new TypeError('Nothing listens there.')
  }) as typeof fetch,
}

/** Adds the regtest network as a user would, then selects it. */
async function selectRegtest(core: ReturnType<typeof createWalletCore>) {
  const draft = createCustomLiquidChainRecord('Regtest')
  const { chainId } = await core.chains.addChain({
    chain: { ...draft, settings: { ...draft.settings, backend: { url: REGTEST_BACKEND_URL } } },
  })

  return core.chains.setSelected({ chainId })
}

function setup(lwk: LiquidNative) {
  const kv = createMemoryKeyValueStore()
  const secureKeys = createMemorySecureKeyStore()
  const clock = createManualClock()
  const core = createWalletCore({
    clock,
    crypto: bunCryptoPort,
    http: regtestHttp,
    kv,
    logger: silent,
    lwk,
    secureKeys,
  })
  const events: WalletEventName[] = []

  for (const event of ['accountsChanged', 'chainChanged'] as const) {
    core.events.on(event, () => events.push(event))
  }

  return { clock, core, events, kv, secureKeys }
}

describe('a wallet driven only through createWalletCore', () => {
  test('is created, unlocked, funded on regtest, sends offline and resets', async () => {
    const offline = offlineRegtestLwk()
    const { clock, core, events, kv, secureKeys } = setup(offline.lwk)
    const policyAsset = offline.funded.network.policyAsset()
    const funded = offline.funded.wollet.balance().get(policyAsset)!

    expect(
      await core.session.create({
        seedMaterial: fixtures.ABANDON,
        idempotencyKey: 'create-abandon',
      }),
    ).toMatchObject({
      hasVault: true,
      isUnlocked: true,
    })
    expect(core.session.lock()).toMatchObject({ hasVault: true, isUnlocked: false })
    expect(await rejectionOf(core.liquid.portfolio.getPortfolio())).toBeInstanceOf(Error)
    expect(await core.session.unlock()).toMatchObject({ isUnlocked: true })

    const { accountGroups, selectedAccountGroupId } = core.accounts.getState()

    expect(accountGroups).toMatchObject([{ groupIndex: 0, kind: 'multichain', name: 'Account 1' }])
    expect(selectedAccountGroupId).toBe(accountGroups[0]!.id)

    expect((await selectRegtest(core)).selectedChainId).toBe(LIQUID_REGTEST_CHAIN_ID)

    const portfolio = await core.liquid.portfolio.refreshPortfolio()

    expect(portfolio.error).toBeNull()
    expect(portfolio.data?.assets).toContainEqual(
      expect.objectContaining({
        amountSats: funded.toString(),
        isNative: true,
        rawAssetId: policyAsset,
      }),
    )
    expect(
      (await core.liquid.wallet.getActivity({ cursor: null, rawAssetId: null })).items.map(
        ({ txid }) => txid,
      ),
    ).toEqual([offline.funded.funding.txid().toString()])

    const recipientAddress = fixtures.foreignAddress(offline.funded.network).toString()
    const amount = '10000'
    const review = await core.liquid.wallet.inspectTransfer({ amount, recipientAddress })
    const quote = review.quotes.find(({ targetBlocks }) => targetBlocks === 1)!

    expect(review).toMatchObject({ amount, recipientAddress, recipientConfidential: true })
    expect(quote.amount).toBe(amount)

    const transfer = {
      amount,
      fee: { feeRateSatsPerKvb: quote.feeRateSatsPerKvb, feeSats: quote.feeSats },
      idempotencyKey: 'send-1',
      recipientAddress,
    }
    // The app refreshes while the send scans, builds and signs the same wallet.
    const [sent, refreshed] = await Promise.all([
      core.liquid.wallet.sendTransfer(transfer),
      core.liquid.portfolio.refreshPortfolio(),
    ])

    expect(refreshed.error).toBeNull()
    expect(offline.mostConcurrentScansOfOneWallet()).toBe(1)
    // A repeated confirmation of the same transfer does not pay twice.
    expect(await core.liquid.wallet.sendTransfer(transfer)).toEqual(sent)
    expect(offline.broadcasts).toHaveLength(1)
    expect(host.Transaction.fromString(offline.broadcasts[0]!).txid().toString()).toBe(sent.txid)

    const pendingKey = pendingTransfersStorageKey(selectedAccountGroupId, LIQUID_REGTEST_CHAIN_ID)
    const pending = {
      amountSats: quote.amount,
      createdAt: clock.now(),
      rawAssetId: policyAsset,
      txid: sent.txid,
    }

    await core.pendingTransfers.add(pendingKey, pending)
    expect(await core.pendingTransfers.load(pendingKey)).toEqual([pending])

    // The sent transaction is held over the next scan: its coins are not offered again.
    const max = await core.liquid.wallet.estimateMaxSend({ recipientAddress })

    expect(BigInt(max.maxAmount) + BigInt(max.feeSats)).toBe(
      funded - BigInt(amount) - BigInt(quote.feeSats),
    )
    expect(await core.liquid.wallet.listHeldTransactions()).toEqual([])

    expect(events).toEqual([
      'accountsChanged',
      'accountsChanged',
      'accountsChanged',
      'chainChanged',
    ])

    expect(await core.session.reset()).toMatchObject({ hasVault: false, isUnlocked: false })
    expect(
      [...kv.entries.keys()].filter(key => key.startsWith(SECURE_VAULT_STORAGE_PREFIX)),
    ).toEqual([])
    expect(secureKeys.entries.size).toBe(0)
  }, 30_000)
})

describe('a send from a funded regtest wallet', () => {
  const AMOUNT = 10_000n

  async function funded() {
    const offline = offlineRegtestLwk()
    const { core } = setup(offline.lwk)

    await core.session.create({ seedMaterial: fixtures.ABANDON, idempotencyKey: 'create-abandon' })
    await selectRegtest(core)
    await core.liquid.portfolio.refreshPortfolio()

    const recipientAddress = fixtures.foreignAddress(offline.funded.network).toString()
    const balance = offline.funded.wollet.balance().get(offline.funded.network.policyAsset())!

    return {
      balance,
      core,
      offline,
      recipientAddress,
      transfer: { amount: AMOUNT.toString(), idempotencyKey: 'send-1', recipientAddress },
    }
  }

  test('whose broadcast may have reached the network keeps its coins held, and a retry sends the same transaction', async () => {
    const { balance, core, offline, recipientAddress, transfer } = await funded()

    offline.failNextBroadcast(new Error('connection reset'))

    expect(await rejectionOf(core.liquid.wallet.sendTransfer(transfer))).toMatchObject({
      code: WALLET_RPC_ERROR_CODES.RESOURCE_UNAVAILABLE,
      data: { reason: WALLET_RPC_ERROR_REASONS.WALLET_TRANSFER_FAILED, stage: 'broadcast' },
    })

    // Another send cannot spend its coins meanwhile: they count as spent.
    const max = await core.liquid.wallet.estimateMaxSend({ recipientAddress })

    expect(BigInt(max.maxAmount) + BigInt(max.feeSats)).toBeLessThan(balance - AMOUNT)

    const sent = await core.liquid.wallet.sendTransfer(transfer)

    expect(offline.broadcasts).toHaveLength(2)
    expect(offline.broadcasts[1]).toBe(offline.broadcasts[0])
    expect(host.Transaction.fromString(offline.broadcasts[0]!).txid().toString()).toBe(sent.txid)
  }, 30_000)

  test('refused by the network forgets its transaction: a retry builds and signs anew', async () => {
    const { core, offline, transfer } = await funded()

    offline.failNextBroadcast(
      new host.LwkError.EsploraHttp({
        body: 'sendrawtransaction RPC error -26: min relay fee not met',
        status: 400,
        url: 'http://esplora/tx',
      }),
    )

    const refused = await rejectionOf(core.liquid.wallet.sendTransfer(transfer))

    expect(refused).toBeInstanceOf(TransactionRefusedError)
    expect(refused).toMatchObject({
      data: { reason: WALLET_RPC_ERROR_REASONS.TRANSACTION_REFUSED, stage: 'broadcast' },
    })

    // Its coins were not held: the wallet's one coin pays the new transaction.
    const sent = await core.liquid.wallet.sendTransfer(transfer)

    expect(offline.broadcasts).toHaveLength(2)
    expect(offline.broadcasts[1]).not.toBe(offline.broadcasts[0])
    expect(host.Transaction.fromString(offline.broadcasts[1]!).txid().toString()).toBe(sent.txid)
  }, 30_000)

  test('whose transaction the node already has counts as sent', async () => {
    const { core, offline, transfer } = await funded()

    offline.failNextBroadcast(
      new host.LwkError.EsploraHttp({
        body: 'sendrawtransaction RPC error -27: Transaction already in block chain',
        status: 400,
        url: 'http://esplora/tx',
      }),
    )

    const sent = await core.liquid.wallet.sendTransfer(transfer)

    expect(host.Transaction.fromString(offline.broadcasts[0]!).txid().toString()).toBe(sent.txid)
    expect(await core.liquid.wallet.sendTransfer(transfer)).toEqual(sent)
    expect(offline.broadcasts).toHaveLength(1)
  }, 30_000)

  test('the wallet cannot pay fails at stage build, naming the missing sats', async () => {
    const { balance, core, transfer } = await funded()

    expect(
      await rejectionOf(
        core.liquid.wallet.sendTransfer({ ...transfer, amount: (balance + 1n).toString() }),
      ),
    ).toMatchObject({
      code: WALLET_RPC_ERROR_CODES.INVALID_PARAMS,
      data: {
        missingSats: expect.any(String),
        reason: WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
        stage: 'build',
      },
    })
  }, 30_000)
})

describe('Lightning composed through createWalletCore', () => {
  test('enables, wakes, invoices and pays on the Liquid group with the test provider', async () => {
    const fake = createFakeLightning({ invoicePrefix: 'lntex', network: 'liquid-testnet' })
    const core = createWalletCore({
      clock: createManualClock(),
      crypto: bunCryptoPort,
      http: regtestHttp,
      kv: createMemoryKeyValueStore(),
      lightning: {
        endpoints: { [LIQUID_TESTNET_CHAIN_ID]: fake.endpoint() },
        provider: fake.provider,
        registrar: fake.registrar,
      },
      logger: silent,
      lwk: host,
      secureKeys: createMemorySecureKeyStore(),
    })

    await core.session.create({ seedMaterial: fixtures.ABANDON, idempotencyKey: 'create-abandon' })

    const scope = {
      accountGroupId: core.accounts.getState().selectedAccountGroupId!,
      chainId: LIQUID_TESTNET_CHAIN_ID,
    }
    const policyAsset = host.Network.testnet().policyAsset().toString()

    expect(
      await core.lightning.availability({ ...scope, chainId: LIQUID_MAINNET_CHAIN_ID }),
    ).toEqual({ available: false, reason: 'no-service-for-chain' })
    // An address is read with Lightning off, and without the provider.
    expect(
      await core.lightning.parsePaymentInput(
        scope,
        fixtures.foreignAddress(host.Network.testnet()).toString(),
      ),
    ).toMatchObject({ kind: 'address' })
    expect(fake.calls).toEqual([])

    expect((await core.lightning.enable(scope)).status).toMatchObject({ state: 'starting' })

    // The node key came from the account's own mnemonic (account 0: the root phrase).
    const [node] = fake.nodes()

    expect(node?.secret).toBe(fakeNodeSecret(fixtures.ABANDON))
    node!.phase = 'running'
    expect(await core.lightning.status(scope, 'active')).toMatchObject({
      readiness: 'needs-funds',
      state: 'on',
    })

    const invoice = await core.lightning.createInvoice(scope, {
      amount: null,
      description: 'coffee',
      rawAssetId: policyAsset,
    })

    expect(invoice.rawAssetId).toBe(policyAsset)

    const request = await core.lightning.parsePaymentInput(scope, invoice.shareText)

    if (request.kind !== 'bolt11') throw new Error(`Read as ${request.kind}`)

    expect(
      (await core.lightning.pay(scope, { fromRawAssetId: null, idempotencyKey: 'pay-1', request }))
        .status,
    ).toBe('complete')
    expect(await core.lightning.payment(scope, request.paymentHash)).toMatchObject({
      rawAssetId: policyAsset,
      status: 'complete',
    })
  }, 30_000)
})

describe.if(process.env.LIQUID_NATIVE_NETWORK_TESTS === '1')('a testnet wallet', () => {
  test('reads the abandon wallet’s assets and activity through Waterfalls', async () => {
    const { core } = setup(host)

    await core.session.create({ seedMaterial: fixtures.ABANDON, idempotencyKey: 'create-abandon' })
    await core.chains.setSelected({ chainId: LIQUID_TESTNET_CHAIN_ID })

    const portfolio = await core.liquid.portfolio.refreshPortfolio()

    expect(portfolio.error).toBeNull()
    expect(portfolio.data?.assets.some(({ amountSats }) => BigInt(amountSats) > 0n)).toBe(true)
    expect(
      (await core.liquid.wallet.getActivity({ cursor: null, rawAssetId: null })).items.length,
    ).toBeGreaterThan(0)
  }, 180_000)
})
