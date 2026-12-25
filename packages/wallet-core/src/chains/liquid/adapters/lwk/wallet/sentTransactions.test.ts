import { describe, expect, test } from 'bun:test'

import { loadWalletNativeHost } from '../../../../../testing/walletNativeHost'
import { TransactionRefusedError } from '../../../../../wallet/sentTransactions'
import { createLwkBlockchainClient } from '../createLwkBlockchainClient'
import { loadHostFixtures } from '../testing/hostFixtures'
import { createLiquidSentTransactions } from './sentTransactions'

async function rejection(pending: Promise<unknown>): Promise<unknown> {
  try {
    await pending
  } catch (error) {
    return error
  }
  throw new Error('Expected the call to fail.')
}

const { LwkError } = await loadWalletNativeHost()

const TXID = 'ab'.repeat(32)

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

let answer: Response = new Response('', { status: 404 })
let broadcastAnswer: () => string = () => TXID

const labelled: [string, unknown][] = []
const sentTransactions = createLiquidSentTransactions({
  clock: { now: () => Date.now() },
  http: { fetch: (async () => answer.clone()) as unknown as typeof fetch },
  logger: silent,
  outdateBalance: () => {},
  recordLabel: async (_chainId, txid, note) => {
    labelled.push([txid, note])
  },
})

function answering(status: number, body: string) {
  answer = new Response(body, { status })
}

function refusing(body: string, status = 400) {
  broadcastAnswer = () => {
    throw new LwkError.EsploraHttp({ body, status, url: 'http://esplora/tx' })
  }
}

// Transaction hexes here are labels: the fake LWK names each transaction after its hex.
function walletScanning(seen: string[]) {
  const applied: string[] = []
  const account = {
    accountGroupId: 'account-group:1',
    chain: { id: 'bip122:regtest', settings: { backend: { url: 'http://esplora/' } } },
    chainId: 'bip122:regtest',
    descriptor: crypto.randomUUID(),
    implementation: {
      blockchainClient: {
        broadcast: async () => {
          const txid = broadcastAnswer()

          return { toString: () => txid }
        },
      },
      lwk: {
        LwkError,
        Transaction: { fromString: (hex: string) => ({ hex, txid: () => `id of ${hex}` }) },
      },
      wollet: {
        applyTransaction: ({ hex }: { hex: string }) => {
          applied.push(hex)
        },
        transactions: () => seen.map(txid => ({ txid: () => txid })),
      },
    },
  }

  const { lwk, wollet } = account.implementation

  return {
    account: account as never,
    applied,
    scanned: { descriptor: account.descriptor, lwk, wollet } as never,
    seen,
  }
}

async function refusal(body: string) {
  refusing(body)

  try {
    return await sentTransactions.broadcast(walletScanning([]).account, '00')
  } finally {
    broadcastAnswer = () => TXID
  }
}

describe('a broadcast the network refuses', () => {
  test("carries the node's reason", async () => {
    expect(
      await rejection(
        refusal(
          'sendrawtransaction RPC error: {"code":-26,"message":"min relay fee not met, 100 < 120"}',
        ),
      ),
    ).toHaveProperty(
      'message',
      expect.stringContaining(
        'The network refused the transaction: min relay fee not met, 100 < 120',
      ),
    )
  })

  test('carries the reason when the node words it as plain text', async () => {
    expect(await rejection(refusal('sendrawtransaction RPC error -26: dust'))).toHaveProperty(
      'message',
      expect.stringContaining('The network refused the transaction: dust'),
    )
  })

  test('does not hold the coins of the transaction', async () => {
    const wallet = walletScanning([])

    refusing('sendrawtransaction RPC error -26: dust')

    try {
      expect(await rejection(sentTransactions.broadcast(wallet.account, 'dead'))).toBeInstanceOf(
        TransactionRefusedError,
      )
    } finally {
      broadcastAnswer = () => TXID
    }

    sentTransactions.applyTo(wallet.scanned)
    expect(wallet.applied).toEqual([])
  })

  test('says when a coin it spends is already spent', async () => {
    expect(
      await rejection(refusal('sendrawtransaction RPC error -25: bad-txns-inputs-missingorspent')),
    ).toHaveProperty('message', expect.stringContaining('a coin it spends is already spent'))
  })

  test('names the status when the backend gives no reason', async () => {
    expect(await rejection(refusal(''))).toHaveProperty(
      'message',
      expect.stringContaining('the backend answered 400'),
    )
  })

  test('is no refusal when the node already has the transaction', async () => {
    for (const answer of [
      'sendrawtransaction RPC error -27: Transaction already in block chain',
      'sendrawtransaction RPC error: {"code":-27,"message":"Transaction outputs already in utxo set"}',
      'sendrawtransaction RPC error: {"code":-26,"message":"txn-already-in-mempool"}',
    ]) {
      expect(await refusal(answer)).toBe('id of 00')
    }
  })

  test('is no refusal when the backend already shows the transaction', async () => {
    answering(200, '{}')

    try {
      expect(
        await refusal('sendrawtransaction RPC error -25: bad-txns-inputs-missingorspent'),
      ).toBe('id of 00')
    } finally {
      answering(404, '')
    }
  })

  test('a server error is no refusal, and the coins stay held as if it was sent', async () => {
    const wallet = walletScanning([])

    refusing('', 503)

    try {
      const failure = await rejection(sentTransactions.broadcast(wallet.account, 'babe'))

      expect(failure).not.toBeInstanceOf(TransactionRefusedError)
      expect(failure).toMatchObject({ inner: { status: 503 } })
    } finally {
      broadcastAnswer = () => TXID
    }

    sentTransactions.applyTo(wallet.scanned)
    expect(wallet.applied).toEqual(['babe'])

    // Sent again, it is still held once.
    broadcastAnswer = () => 'id of babe'

    try {
      await sentTransactions.broadcast(wallet.account, 'babe')
    } finally {
      broadcastAnswer = () => TXID
    }

    sentTransactions.applyTo(wallet.scanned)
    expect(wallet.applied).toEqual(['babe', 'babe'])
  })

  test('but a backend that cannot be reached is not reported as a refusal', async () => {
    broadcastAnswer = () => {
      throw new LwkError.Generic({ msg: 'error sending request' })
    }

    try {
      expect(
        await rejection(sentTransactions.broadcast(walletScanning([]).account, '00')),
      ).toMatchObject({ inner: { msg: 'error sending request' } })
    } finally {
      broadcastAnswer = () => TXID
    }
  })
})

describe('a transaction the wallet sent', () => {
  test('counts against each later scan until a scan shows the transaction', async () => {
    const wallet = walletScanning([])

    expect(await sentTransactions.broadcast(wallet.account, 'beef')).toBe(TXID)

    sentTransactions.applyTo(wallet.scanned)
    expect(wallet.applied).toEqual(['beef'])

    wallet.seen.push(TXID)
    sentTransactions.applyTo(wallet.scanned)
    wallet.seen.pop()
    sentTransactions.applyTo(wallet.scanned)
    expect(wallet.applied).toEqual(['beef'])
  })

  test('counts the same way when signed and handed back unsent', async () => {
    const wallet = walletScanning([])

    await sentTransactions.remember(wallet.account, 'cafe', {
      action: 'Pay',
      holding: [],
      origin: 'https://dapp.example',
    })
    sentTransactions.applyTo(wallet.scanned)
    expect(wallet.applied).toEqual(['cafe'])

    wallet.seen.push('id of cafe')
    sentTransactions.applyTo(wallet.scanned)
    expect(wallet.applied).toEqual(['cafe'])
  })

  test('is listed for its account until the chain knows the transaction, or until released', async () => {
    const wallet = walletScanning([])
    const { chain } = wallet.account as { chain: never }
    const signedFor = {
      action: 'Pay',
      holding: [{ amount: '1000', assetId: 'bip122:regtest/elip144:lbtc' }],
      origin: 'https://dapp.example',
    }

    await sentTransactions.remember(wallet.account, 'f00d', signedFor)
    await sentTransactions.remember(wallet.account, 'd00d', signedFor)

    answering(404, '')
    expect(
      (await sentTransactions.signedFor(chain, 'account-group:1')).map(({ txid }) => txid),
    ).toEqual(['id of f00d', 'id of d00d'])
    expect(await sentTransactions.signedFor(chain, 'account-group:2')).toEqual([])

    sentTransactions.release('id of f00d')
    answering(200, '{}')
    expect(await sentTransactions.signedFor(chain, 'account-group:1')).toEqual([])
  })

  test('is labelled with the dapp and action that asked for the transaction', async () => {
    const wallet = walletScanning([])
    const note = { action: 'Pay', origin: 'https://dapp.example' }

    await sentTransactions.broadcast(wallet.account, 'beef', note)
    await sentTransactions.broadcast(wallet.account, 'feed')

    expect(labelled.filter(([txid]) => txid === TXID)).toEqual([[TXID, note]])
  })
})

describe.if(process.env.WALLET_NATIVE_NETWORK_TESTS === '1')('a testnet broadcast', () => {
  test('a transaction the node refuses carries its reason', async () => {
    answering(404, '')

    const host = await loadWalletNativeHost()
    const { FUNDING_TX_HEX } = await loadHostFixtures()
    const network = host.Network.testnet()
    const chain = {
      id: 'bip122:liquid-testnet',
      settings: { backend: { timeout: 60, url: 'https://blockstream.info/liquidtestnet/api' } },
    }
    const account = {
      chainId: chain.id,
      descriptor: 'testnet',
      implementation: {
        blockchainClient: createLwkBlockchainClient(host, chain as never, network, silent),
        lwk: host,
      },
    } as never

    // A regtest transaction spends nothing that exists on testnet.
    expect(await rejection(sentTransactions.broadcast(account, FUNDING_TX_HEX))).toBeInstanceOf(
      TransactionRefusedError,
    )
  }, 60_000)
})

describe('held transactions', () => {
  test('stop counting against scans once the hold expires', async () => {
    let now = 0
    const held = createLiquidSentTransactions({
      clock: { now: () => now },
      http: { fetch: (async () => new Response('', { status: 404 })) as unknown as typeof fetch },
      logger: silent,
      outdateBalance: () => {},
      recordLabel: async () => {},
    })
    const wallet = walletScanning([])

    await held.broadcast(wallet.account, 'beef')
    now = 10 * 60_000

    held.applyTo(wallet.scanned)
    expect(wallet.applied).toEqual([])
  })
})
