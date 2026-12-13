import { describe, expect, test } from 'bun:test'

import type { NetworkLike, TransactionLike, UpdateLike, WolletLike } from '@repo/liquid-native'
import type { Logger } from '@repo/logger'

import { pendingTransfersStorageKey } from './accounts/pending-transfers/pendingTransfersStore'
import {
  LIQUID_REGTEST_CHAIN_ID,
  LIQUID_TESTNET_CHAIN_ID,
} from './chains/liquid/domain/LiquidChain'
import { createWalletCore } from './createWalletCore'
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
 * the abandon wallet's funding transaction, and broadcasts are recorded instead of sent. Each scan
 * takes a few milliseconds so overlapping scans of one wallet would be seen.
 */
function offlineRegtestLwk() {
  const funded = fixtures.fundedRegtestWallet()
  const broadcasts: string[] = []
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
    funded,
    lwk: { ...host, EsploraClientBuilder: OfflineEsploraClientBuilder } as unknown as LiquidNative,
    mostConcurrentScansOfOneWallet: () => mostConcurrentScansOfOneWallet,
  }
}

function setup(lwk: LiquidNative) {
  const kv = createMemoryKeyValueStore()
  const secureKeys = createMemorySecureKeyStore()
  const clock = createManualClock()
  const core = createWalletCore({
    clock,
    crypto: bunCryptoPort,
    http: { fetch },
    kv,
    logger: silent,
    lwk,
    // Nothing listens there, so fee estimates fall back to the default rate at once.
    regtestBackendUrl: 'http://127.0.0.1:1',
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

    expect(
      (await core.chains.setSelected({ chainId: LIQUID_REGTEST_CHAIN_ID })).selectedChainId,
    ).toBe(LIQUID_REGTEST_CHAIN_ID)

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

    // The app refreshes while the send scans, builds and signs the same wallet.
    const [sent, refreshed] = await Promise.all([
      core.liquid.wallet.sendTransfer({
        amount,
        fee: { feeRateSatsPerKvb: quote.feeRateSatsPerKvb, feeSats: quote.feeSats },
        recipientAddress,
      }),
      core.liquid.portfolio.refreshPortfolio(),
    ])

    expect(refreshed.error).toBeNull()
    expect(offline.mostConcurrentScansOfOneWallet()).toBe(1)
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
