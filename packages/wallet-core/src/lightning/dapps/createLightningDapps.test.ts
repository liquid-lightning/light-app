import { describe, expect, test } from 'bun:test'

import type { Logger } from '@repo/logger'
import { LIGHTNING_WALLET_RPC_METHODS } from '@repo/wallet-rpc'

import type { AccountModelState } from '../../accounts/account-registry/model/account-model'
import type { ChainRecord } from '../../chains/ChainRecord'
import { createDappChains } from '../../dapps/dappChains'
import { createTestFamily, testChainRecord } from '../../testing/dappCore'
import {
  bunCryptoPort,
  createManualClock,
  createMemoryKeyValueStore,
  createMemorySecureKeyStore,
} from '../../testing/memoryPorts'
import { rejectionOf } from '../../testing/rejection'
import { createSecureVault } from '../../vault/createSecureVault'
import type { ConfirmationReceipt, ConfirmationRequest } from '../../wallet-rpc/confirmation'
import { WALLET_RPC_ERROR_REASONS, WalletRpcError } from '../../wallet-rpc/errors'
import type { WalletRpcBaseContext } from '../../wallet-rpc/types'
import type { LightningScope } from '../contract'
import { createLightningService } from '../createLightningService'
import { createLightningNodeRecords, createLightningNodesStore } from '../nodeRecords'
import {
  createLightningOperationRecords,
  createLightningOperationsStore,
} from '../operations/operationRecords'
import {
  createFakeLightning,
  FAKE_ISSUED_ASSET_ID,
  FAKE_NATIVE_ASSET_ID,
} from '../testing/createFakeLightning'
import { createLightningDapps } from './createLightningDapps'

const silent: Logger = {
  child: () => silent,
  debug() {},
  error() {},
  event() {},
  info() {},
  warn() {},
}

const METHODS = LIGHTNING_WALLET_RPC_METHODS
const ACCOUNT = 'account-group:1'
const CHAIN: ChainRecord = {
  family: 'bitcoin',
  id: 'bip122:regtest',
  name: 'Regtest',
  settings: { esploraUrl: 'http://regtest.invalid', network: 'regtest' },
}
const SCOPE: LightningScope = { accountGroupId: ACCOUNT, chainId: CHAIN.id }
const ACCOUNT_MODEL = {
  accountGroups: { [ACCOUNT]: { groupIndex: 0, id: ACCOUNT, name: 'Main', walletId: 'wallet:1' } },
  selectedAccountGroupId: ACCOUNT,
  wallets: { 'wallet:1': { keySourceId: 'key-source:1' } },
} as unknown as AccountModelState

async function setup({ enabled = true }: { enabled?: boolean } = {}) {
  const fake = createFakeLightning()
  const vault = createSecureVault({
    clock: createManualClock(),
    crypto: bunCryptoPort,
    kv: createMemoryKeyValueStore(),
    secureKeys: createMemorySecureKeyStore(),
  })

  await vault.create()

  const lightning = createLightningService({
    client: fake.client({ chainIds: [CHAIN.id] }),
    clock: createManualClock(),
    crypto: bunCryptoPort,
    events: { emit: () => {}, on: () => () => {} },
    families: { bitcoin: { lightning: fake.adapter() } },
    listChains: async () => [CHAIN],
    logger: silent,
    onLocked: () => () => {},
    onUnlocked: () => () => {},
    outdateBalance: () => {},
    operationRecords: createLightningOperationRecords(
      createLightningOperationsStore(vault.storage),
    ),
    records: createLightningNodeRecords(createLightningNodesStore(vault.storage)),
  })
  const dapps = createLightningDapps({
    crypto: bunCryptoPort,
    enabledChain: lightning.enabledChain,
    keyManager: { getUnlockedState: () => ({ accountModel: ACCOUNT_MODEL }) as never },
    lightning: lightning.service,
    logger: silent,
    messages: lightning.messages,
    servesChain: lightning.servesChain,
  })

  if (enabled) {
    await lightning.service.enable(SCOPE)
    fake.nodeOf(`mnemonic(${ACCOUNT})`)!.phase = 'running'
    await lightning.service.status(SCOPE, 'active')
  }

  const asked: ConfirmationRequest[] = []
  const receipts: ConfirmationReceipt[] = []
  /** The person approves every request; one that completes on screen completes. */
  const context = (granted: readonly string[] = []): WalletRpcBaseContext => ({
    authorization: { isGranted: method => granted.includes(method) },
    confirm: async (request, complete) => {
      asked.push(await request)

      if (complete) receipts.push(await complete(undefined))

      return { approved: true }
    },
  })
  const call = (method: string, params?: unknown, granted?: readonly string[]) =>
    dapps.dispatch({
      accounts: { accountGroupIds: [ACCOUNT] },
      chain: CHAIN,
      context: context(granted),
      network: 'Regtest',
      request: { method, params },
    })

  return { asked, call, dapps, fake, lightning, receipts }
}

async function reasonOf(promise: Promise<unknown>) {
  const error = await rejectionOf(promise)

  expect(error).toBeInstanceOf(WalletRpcError)

  return (error as WalletRpcError).data.reason
}

describe('Lightning dapp methods', () => {
  test('refuse an account without Lightning before asking', async () => {
    const { asked, call } = await setup({ enabled: false })

    expect(await reasonOf(call(METHODS.GET_BALANCE, {}, [METHODS.GET_BALANCE]))).toBe(
      WALLET_RPC_ERROR_REASONS.LIGHTNING_NOT_ENABLED,
    )
    expect(asked).toEqual([])
  })

  test('a granted read runs without asking; an ungranted one asks', async () => {
    const { asked, call } = await setup()

    const balance = (await call(METHODS.GET_BALANCE, undefined, [METHODS.GET_BALANCE])) as {
      balances: { assetId: string; symbol: string; canSend: string }[]
    }

    expect(asked).toEqual([])
    expect(balance.balances.map(({ assetId, symbol }) => ({ assetId, symbol }))).toEqual([
      { assetId: FAKE_NATIVE_ASSET_ID, symbol: 'FAKE' },
      { assetId: FAKE_ISSUED_ASSET_ID, symbol: 'TKN' },
    ])

    await call(METHODS.GET_INFO)

    expect(asked.map(request => request.data)).toEqual([{ kind: METHODS.GET_INFO }])
  })

  test('payInvoice asks even when granted and completes on screen', async () => {
    const { asked, call, receipts } = await setup()
    const hash = 'ab'.repeat(32)

    const result = await call(METHODS.PAY_INVOICE, { invoice: `lnfake1${hash}` }, [
      METHODS.PAY_INVOICE,
    ])

    expect(result).toEqual({
      fee: '1',
      paymentHash: hash,
      preimage: 'ff'.repeat(32),
      status: 'complete',
    })
    expect(asked[0]?.data).toMatchObject({
      account: 'Main',
      amount: '1000',
      assetId: FAKE_NATIVE_ASSET_ID,
      kind: METHODS.PAY_INVOICE,
      network: 'Regtest',
      request: { kind: 'bolt11', paymentHash: hash },
      scope: SCOPE,
    })
    expect(receipts).toEqual([
      {
        amount: '1000',
        assetId: FAKE_NATIVE_ASSET_ID,
        fee: '1',
        kind: 'lightning-payment',
        network: 'Regtest',
        paymentHash: hash,
        scope: SCOPE,
        status: 'complete',
      },
    ])
  })

  test('payInvoice takes an amount only for a request without one', async () => {
    const { asked, call } = await setup()

    expect(await reasonOf(call(METHODS.PAY_INVOICE, { invoice: 'lno1offer' }))).toBe(
      WALLET_RPC_ERROR_REASONS.INVALID_LIGHTNING_REQUEST,
    )
    expect(
      await reasonOf(call(METHODS.PAY_INVOICE, { amount: '5000', invoice: 'lno1offer-2000' })),
    ).toBe(WALLET_RPC_ERROR_REASONS.INVALID_LIGHTNING_REQUEST)
    expect(asked).toEqual([])

    await call(METHODS.PAY_INVOICE, { amount: '5000', invoice: 'lno1offer' })

    expect(asked[0]?.data).toMatchObject({ amount: '5000', request: { kind: 'bolt12' } })
  })

  test('a failed payment answers lightning_payment_failed', async () => {
    const { call, fake } = await setup()

    fake.nextPay({ kind: 'failed' })

    expect(
      await reasonOf(call(METHODS.PAY_INVOICE, { invoice: `lnfake1${'cd'.repeat(32)}` })),
    ).toBe(WALLET_RPC_ERROR_REASONS.LIGHTNING_PAYMENT_FAILED)
  })

  test('makeInvoice and lookupInvoice: an issued asset needs an amount; unknown hashes are not found', async () => {
    const { call } = await setup()

    expect(await reasonOf(call(METHODS.MAKE_INVOICE, { assetId: FAKE_ISSUED_ASSET_ID }))).toBe(
      WALLET_RPC_ERROR_REASONS.INVALID_LIGHTNING_REQUEST,
    )

    const invoice = (await call(METHODS.MAKE_INVOICE, { description: 'coffee' })) as {
      paymentHash: string
      invoice: string
    }

    expect(invoice.invoice).toBe(`lnfake1${invoice.paymentHash}`)
    expect(await call(METHODS.LOOKUP_INVOICE, { paymentHash: invoice.paymentHash })).toMatchObject({
      assetId: FAKE_NATIVE_ASSET_ID,
      state: 'unpaid',
      type: 'incoming',
    })

    const paid = 'ef'.repeat(32)

    await call(METHODS.PAY_INVOICE, { invoice: `lnfake1${paid}` })

    expect(await call(METHODS.LOOKUP_INVOICE, { paymentHash: paid })).toMatchObject({
      state: 'complete',
      type: 'outgoing',
    })
    expect(await reasonOf(call(METHODS.LOOKUP_INVOICE, { paymentHash: '01'.repeat(32) }))).toBe(
      WALLET_RPC_ERROR_REASONS.LIGHTNING_NOT_FOUND,
    )
  })

  test('signMessage asks even when granted; verifyMessage checks the signature', async () => {
    const { asked, call } = await setup()

    const signed = (await call(METHODS.SIGN_MESSAGE, { message: 'hello' }, [
      METHODS.SIGN_MESSAGE,
    ])) as { signature: string }

    expect(asked.map(request => request.data)).toEqual([
      {
        account: 'Main',
        kind: METHODS.SIGN_MESSAGE,
        message: 'hello',
        network: 'Regtest',
        scope: SCOPE,
      },
    ])
    expect(
      await call(METHODS.VERIFY_MESSAGE, { message: 'hello', signature: signed.signature }),
    ).toMatchObject({ valid: true })
    expect(
      await call(METHODS.VERIFY_MESSAGE, { message: 'hullo', signature: signed.signature }),
    ).toMatchObject({ valid: false })
  })
})

describe('Lightning methods on dapp chains', () => {
  test('are served beside the family methods only on chains with Lightning, and routed there', async () => {
    const { dapps } = await setup()
    const family = createTestFamily({
      chains: { [CHAIN.id]: 'Regtest', 'bip122:mainnet': 'Mainnet' },
      id: 'bitcoin',
      methods: ['signPsbt'],
      readMethods: [],
    })
    const chains = createDappChains({
      families: { bitcoin: { dapps: family.dapps }, liquid: {} },
      lightning: dapps,
      listChains: async () => [CHAIN, testChainRecord('bitcoin', 'bip122:mainnet', 'Mainnet')],
    })

    const served = (await chains.resolve(CHAIN.id))!
    const unserved = (await chains.resolve('bip122:mainnet'))!

    expect(served.methods).toEqual(['signPsbt', ...dapps.methods])
    expect(served.readMethods).toEqual([...dapps.readMethods])
    expect(unserved.methods).toEqual(['signPsbt'])

    const granted = { authorization: { isGranted: () => true } }

    expect(
      await served.dispatch({
        accounts: { accountGroupIds: [ACCOUNT] },
        context: granted,
        request: { method: METHODS.GET_INFO },
      }),
    ).toMatchObject({ network: 'fake-regtest' })
    expect(family.calls).toEqual([])
  })
})
