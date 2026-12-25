import { describe, expect, test } from 'bun:test'

import type { TransactionLike } from '@repo/wallet-native'

import { loadWalletNativeHost } from '../../../../../../testing/walletNativeHost'
import { WALLET_RPC_ERROR_REASONS } from '../../../../../../wallet-rpc/errors'
import { LIQUID_MAINNET_CHAIN_ID, LIQUID_TESTNET_CHAIN_ID } from '../../../../domain/LiquidChain'
import { loadHostFixtures } from '../../testing/hostFixtures'
import { createLiquidSentTransactions, type LiquidSentTransactions } from '../sentTransactions'
import { inspectTransfer, parseAddress, quoteTransfer, sendTransfer } from './index'

async function rejection(pending: Promise<unknown>): Promise<unknown> {
  try {
    await pending
  } catch (error) {
    return error
  }
  throw new Error('Expected the call to fail.')
}

const host = await loadWalletNativeHost()
const fixtures = await loadHostFixtures()

type Recorded = { calls: string[] }

const recorded: Recorded = { calls: [] }
const FEE_SATS = 31n

let insufficient = false
let explicitCoins: { unblinded: () => { asset: () => string; value: () => bigint } }[] = []

const explicitCoin = (asset: string, value: bigint) => ({
  unblinded: () => ({ asset: () => asset, value: () => value }),
})

function makeBuilder() {
  const builder = {
    addExternalUtxos(utxos: typeof explicitCoins) {
      recorded.calls.push(`coins:${utxos.map(utxo => utxo.unblinded().value()).join('+')}`)

      return builder
    },
    addExplicitRecipient(address: { isBlinded: () => boolean }, satoshi: bigint) {
      if (address.isBlinded()) {
        throw new Error('Address must be explicit')
      }

      recorded.calls.push(`explicit:${satoshi}`)

      return builder
    },
    addLbtcRecipient(address: { isBlinded: () => boolean }, satoshi: bigint) {
      if (!address.isBlinded()) {
        throw new Error('Address must be confidential')
      }

      recorded.calls.push(`lbtc:${satoshi}`)

      return builder
    },
    addRecipient(address: { isBlinded: () => boolean }, satoshi: bigint) {
      if (!address.isBlinded()) {
        throw new Error('Address must be confidential')
      }

      recorded.calls.push(`asset:${satoshi}`)

      return builder
    },
    drainLbtcTo(address: { isBlinded: () => boolean }) {
      if (!address.isBlinded()) {
        throw new Error('Address must be confidential')
      }

      recorded.calls.push('sendAll')

      return builder
    },
    drainLbtcToExplicit() {
      recorded.calls.push('sendAllExplicit')

      return builder
    },
    drainLbtcWallet() {
      return builder
    },
    feeRate(rate: number) {
      recorded.calls.push(`rate:${rate}`)

      return builder
    },
    async finish() {
      if (insufficient) {
        throw new host.LwkError.InsufficientFunds({ assetId: POLICY, missingSats: 7n })
      }

      return {
        outputs: () => [
          { amount: () => 5000n, scriptPubkey: () => ({ bytes: () => new Uint8Array(22) }) },
          { amount: () => FEE_SATS, scriptPubkey: () => ({ bytes: () => new Uint8Array() }) },
        ],
        extractTx: async () => ({ toString: () => 'tx', txid: () => 'tx-id' }),
        toString: () => 'pset',
      }
    },
  }

  return builder
}

const POLICY = '6f0279e9ed041c3d710a9f57d0c02928416460c4b722ae3457a11eec381c526d'
let blinded = true

const fakeLwk = {
  Address: class {
    isBlinded() {
      return blinded
    }
    isMainnet() {
      return false
    }
    toString() {
      return blinded ? 'tlq1_confidential' : 'tex1_explicit'
    }
  },
  LwkError: host.LwkError,
  TxBuilder: class {
    constructor() {
      return makeBuilder() as never
    }
  },
}

const sent = { broadcast: async () => 'sent' } as unknown as LiquidSentTransactions

const account = {
  accountIdentifier: 'acct',
  chain: {},
  chainId: 'bip122:liquid-testnet',
  implementation: {
    lwk: fakeLwk,
    network: {},
    signer: { sign: async (pset: unknown) => pset },
    wollet: {
      balance: () => new Map([[POLICY, 100_000n]]),
      explicitUtxos: () => explicitCoins,
      finalize: async (pset: unknown) => pset,
    },
  },
  policyAssetId: `bip122:liquid-testnet/asset:${POLICY}`,
  rawPolicyAssetId: POLICY,
} as never

const TOKEN = 'b'.repeat(64)

async function send(
  overrides: Record<string, unknown> = {},
  rawAssetId = POLICY,
  fee?: { feeRateSatPerKvb: number; feeSats: string },
) {
  recorded.calls = []

  return sendTransfer(
    sent,
    account,
    { amount: '5000', recipientAddress: 'irrelevant', ...overrides } as never,
    rawAssetId,
    fee,
  )
}

describe('which builder call a recipient gets', () => {
  test('a confidential recipient takes the ordinary L-BTC path', async () => {
    blinded = true

    expect(await send()).toEqual({ txid: 'sent' })
    expect(recorded.calls).toEqual(['lbtc:5000'])
  })

  test('an explicit recipient takes the explicit path', async () => {
    blinded = false

    expect(await send()).toEqual({ txid: 'sent' })
    expect(recorded.calls).toEqual(['explicit:5000'])
  })

  test('a confidential recipient of an issued asset keeps the ordinary asset path', async () => {
    blinded = true

    expect(await send({}, TOKEN)).toEqual({ txid: 'sent' })
    expect(recorded.calls).toEqual(['asset:5000'])
  })

  test('an explicit recipient of an issued asset takes the same explicit path', async () => {
    blinded = false

    expect(await send({}, TOKEN)).toEqual({ txid: 'sent' })
    expect(recorded.calls).toEqual(['explicit:5000'])
  })

  test('sending all drains to an explicit output for an address with no blinding key', async () => {
    blinded = false
    await send({ sendAll: true })
    expect(recorded.calls).toEqual(['sendAllExplicit'])

    blinded = true
    await send({ sendAll: true })
    expect(recorded.calls).toEqual(['sendAll'])
  })
})

describe('which explicit coins a transfer spends', () => {
  test("L-BTC's and the sent asset's, never another asset's", async () => {
    blinded = true
    explicitCoins = [
      explicitCoin(POLICY, 1n),
      explicitCoin(TOKEN, 2n),
      explicitCoin('c'.repeat(64), 3n),
    ]

    try {
      await send()
      expect(recorded.calls).toEqual(['coins:1', 'lbtc:5000'])

      await send({}, TOKEN)
      expect(recorded.calls).toEqual(['coins:1+2', 'asset:5000'])
    } finally {
      explicitCoins = []
    }
  })
})

describe('the fee shown is the fee paid', () => {
  test('a quote builds at the given rate and reads the fee output', async () => {
    blinded = true
    recorded.calls = []

    expect(
      await quoteTransfer(
        account,
        { amount: '5000', recipientAddress: 'irrelevant' } as never,
        POLICY,
        250,
      ),
    ).toEqual({ amount: '5000', feeRateSatPerKvb: 250, feeSats: '31' })
    expect(recorded.calls).toEqual(['rate:250', 'lbtc:5000'])
  })

  test('sending all quotes what is left after the fee', async () => {
    const quote = await quoteTransfer(
      account,
      { amount: '0', recipientAddress: 'irrelevant', sendAll: true } as never,
      POLICY,
      100,
    )

    expect(quote.amount).toBe((100_000n - FEE_SATS).toString())
  })

  test('a send at the reviewed fee goes through', async () => {
    expect(await send({}, POLICY, { feeRateSatPerKvb: 250, feeSats: FEE_SATS.toString() })).toEqual(
      { txid: 'sent' },
    )
    expect(recorded.calls).toEqual(['rate:250', 'lbtc:5000'])
  })

  test('a send whose fee moved since the review is refused', async () => {
    expect(
      await rejection(send({}, POLICY, { feeRateSatPerKvb: 250, feeSats: '30' })),
    ).toHaveProperty(
      'message',
      expect.stringContaining('The network fee changed. Please review the transfer again.'),
    )
  })
})

describe('a transfer the wallet cannot pay', () => {
  test('is refused as a request error, not a backend failure', async () => {
    insufficient = true

    try {
      expect(await rejection(send())).toMatchObject({
        data: {
          assetId: POLICY,
          missingSats: '7',
          reason: WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST,
        },
        message: 'Not enough funds to cover the amount and the network fee.',
      })
    } finally {
      insufficient = false
    }
  })
})

describe('checking a recipient address', () => {
  const MNEMONIC =
    'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
  const testnet = new host.SmplxSigner(MNEMONIC, 'liquidtestnet')
  const mainnet = new host.SmplxSigner(MNEMONIC, 'liquid')
  const onChain = (chainId: string) => ({ chainId, implementation: { lwk: host } }) as never
  const testnetAccount = onChain(LIQUID_TESTNET_CHAIN_ID)

  test('a confidential address is valid and confidential', () => {
    const address = testnet.confidentialAddress()

    expect(parseAddress(testnetAccount, address)).toEqual({
      address,
      isConfidential: true,
      status: 'valid',
    })
  })

  test('an explicit address is valid and not confidential', () => {
    const address = testnet.address()

    expect(parseAddress(testnetAccount, address)).toEqual({
      address,
      isConfidential: false,
      status: 'valid',
    })
  })

  test('text that is no address is invalid', () => {
    for (const value of ['', 'not an address', `${testnet.address()}x`]) {
      expect(parseAddress(testnetAccount, value)).toEqual({ status: 'invalid' })
    }
  })

  test("another network's address is refused either way round", () => {
    expect(parseAddress(testnetAccount, mainnet.confidentialAddress())).toEqual({
      status: 'wrong-network',
    })
    expect(parseAddress(onChain(LIQUID_MAINNET_CHAIN_ID), testnet.address())).toEqual({
      status: 'wrong-network',
    })
  })

  test('a transfer review refuses the same addresses as request errors', async () => {
    const review = (recipientAddress: string) =>
      inspectTransfer(testnetAccount, { amount: '1', recipientAddress } as never, POLICY)

    expect(await rejection(review('not an address'))).toMatchObject({
      data: { reason: WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST },
      message: 'Invalid Liquid recipient address.',
    })
    expect(await rejection(review(mainnet.address()))).toMatchObject({
      data: { reason: WALLET_RPC_ERROR_REASONS.INVALID_TRANSFER_REQUEST },
      message: 'Liquid recipient address network does not match the connected chain.',
    })
  })
})

describe('a transfer from a funded wallet, built and signed by LWK', () => {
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

  function fundedAccount() {
    const wallet = fixtures.fundedRegtestWallet()
    const broadcasts: TransactionLike[] = []
    const fundedAccount = {
      accountIdentifier: 'acct',
      chain: {},
      chainId: 'bip122:liquid-regtest',
      descriptor: wallet.descriptor.toString(),
      implementation: {
        blockchainClient: {
          broadcast: async (tx: TransactionLike) => {
            broadcasts.push(tx)

            return tx.txid()
          },
        },
        lwk: host,
        network: wallet.network,
        signer: wallet.signer,
        wollet: wallet.wollet,
      },
      policyAssetId: `bip122:liquid-regtest/asset:${fixtures.REGTEST_POLICY_ASSET}`,
      rawPolicyAssetId: fixtures.REGTEST_POLICY_ASSET,
    } as never

    return {
      account: fundedAccount,
      broadcasts,
      scanned: { descriptor: wallet.descriptor.toString(), lwk: host, wollet: wallet.wollet },
      wallet,
    }
  }

  const sentTransactions = () =>
    createLiquidSentTransactions({
      clock: { now: () => Date.now() },
      http: { fetch: (async () => new Response('', { status: 404 })) as unknown as typeof fetch },
      logger: silent,
      outdateBalance: () => {},
      recordLabel: async () => {},
    })

  test('an amount above the balance names the missing sats', async () => {
    const { account: funded, wallet } = fundedAccount()

    expect(
      await rejection(
        quoteTransfer(
          funded,
          {
            amount: '10000000',
            recipientAddress: wallet.wollet.address(5).address().toString(),
          } as never,
          fixtures.REGTEST_POLICY_ASSET,
          100,
        ),
      ),
    ).toMatchObject({
      data: { assetId: fixtures.REGTEST_POLICY_ASSET },
      message: 'Not enough funds to cover the amount and the network fee.',
    })
  })

  test('coins received on an explicit address can be sent, in part and all at once', async () => {
    const { account: funded, broadcasts, scanned, wallet } = fundedAccount()
    const asset = fixtures.REGTEST_POLICY_ASSET
    const held = sentTransactions()
    const own = wallet.wollet.address(3).address().toUnconfidential().toString()
    const recipientAddress = wallet.wollet.address(5).address().toString()

    // As the Lightning node pays the wallet: to an unconfidential address.
    await sendTransfer(held, funded, { amount: '60000', recipientAddress: own } as never, asset)
    held.applyTo(scanned)

    const confidential = wallet.wollet.balance().get(asset)!

    expect(confidential).toBeLessThan(50_000n)

    const part = { amount: '50000', recipientAddress } as never

    expect(BigInt((await quoteTransfer(funded, part, asset, 100)).amount)).toBe(50_000n)

    const all = { amount: '0', recipientAddress, sendAll: true } as never
    const quote = await quoteTransfer(funded, all, asset, 100)

    expect(BigInt(quote.amount)).toBe(confidential + 60_000n - BigInt(quote.feeSats))

    await sendTransfer(held, funded, all, asset, {
      feeRateSatPerKvb: 100,
      feeSats: quote.feeSats,
    })
    held.applyTo(scanned)

    expect(broadcasts).toHaveLength(2)
    expect(wallet.wollet.explicitUtxos()).toHaveLength(0)
    // Paid to itself, now confidential.
    expect(wallet.wollet.balance().get(asset)).toBe(BigInt(quote.amount))
  })

  test('a send pays the quoted fee and the wallet counts it before the next scan', async () => {
    const { account: funded, broadcasts, scanned, wallet } = fundedAccount()
    const params = {
      amount: '5000',
      recipientAddress: wallet.wollet.address(5).address().toString(),
    } as never
    const quote = await quoteTransfer(funded, params, fixtures.REGTEST_POLICY_ASSET, 100)
    const balance = wallet.wollet.balance().get(fixtures.REGTEST_POLICY_ASSET)!
    const held = sentTransactions()

    const { txid } = await sendTransfer(held, funded, params, fixtures.REGTEST_POLICY_ASSET, {
      feeRateSatPerKvb: 100,
      feeSats: quote.feeSats,
    })

    expect(broadcasts.map(tx => tx.txid().toString())).toEqual([txid])

    held.applyTo(scanned)
    // Paid to itself: only the fee leaves the wallet.
    expect(wallet.wollet.balance().get(fixtures.REGTEST_POLICY_ASSET)).toBe(
      balance - BigInt(quote.feeSats),
    )
  })
})
