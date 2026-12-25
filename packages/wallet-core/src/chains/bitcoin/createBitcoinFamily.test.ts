import { describe, expect, test } from 'bun:test'

import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils.js'
import type { Logger } from '@repo/logger'
import type { BitcoinWalletLike } from '@repo/wallet-native'
import {
  BITCOIN_MAINNET_CHAIN_ID,
  BITCOIN_REGTEST_CHAIN_ID,
  BITCOIN_SIGNET_CHAIN_ID,
  type BitcoinGetAccountAddressesResult,
  type Caip27InvokeMethodResult,
} from '@repo/wallet-rpc'

import { createWalletCore, type WalletCore } from '../../createWalletCore'
import {
  DAPP_CONNECT_CONFIRMATION_KIND,
  type DappConnectResult,
} from '../../dapps/connectConfirmation'
import type { DappRequester } from '../../dapps/contract'
import { keyManagerSecretMaterial } from '../../key-manager/secret-material'
import type { WalletNative } from '../../ports'
import { hasKind } from '../../shared/guards'
import {
  bunCryptoPort,
  createManualClock,
  createMemoryKeyValueStore,
  createMemorySecureKeyStore,
} from '../../testing/memoryPorts'
import { rejectionOf } from '../../testing/rejection'
import { loadWalletNativeHost } from '../../testing/walletNativeHost'
import { stringToBase64Url } from '../../vault/crypto'
import { SECURE_VAULT_ITEM_STORAGE_PREFIX } from '../../vault/records'
import type { WalletScope } from '../../wallet/types'
import { BITCOIN_WALLETS_STORAGE_PREFIX } from './adapters/bdk/bitcoinWalletStore'
import { isBitcoinSendTransferConfirmationData } from './application/methods/sendTransfer'
import { createCustomBitcoinChainRecord } from './chains/createBuiltInBitcoinChains'

const host = await loadWalletNativeHost()

const ABANDON =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const OTHER = 'legal winner thank year wave sausage worth useful legal winner thank yellow'
const REGTEST_URL = 'http://bitcoin-regtest.test'
const OTHER_REGTEST_URL = 'http://other-bitcoin-regtest.test'
const REGTEST_GENESIS = '0f9188f13cb7b2c71f2a335e3a4fc328bf5beb436012afca590b1a11466e2206'
/** Any 80-byte header: the network is a Bitcoin one, not Elements. */
const BITCOIN_HEADER = '00'.repeat(80)
const FUNDED = 100_000n
const NATIVE_ASSET = `${BITCOIN_REGTEST_CHAIN_ID}/slip44:0`
const REQUESTER: DappRequester = {
  metadata: { icons: [], name: 'Example', url: 'https://app.example.org' },
  verified: { origin: 'https://app.example.org', validation: 'VALID' },
}

const silent: Logger = {
  child: () => silent,
  debug() {},
  error() {},
  event() {},
  info() {},
  warn() {},
}

const u32le = (n: number) => {
  const bytes = new Uint8Array(4)

  new DataView(bytes.buffer).setUint32(0, n, true)

  return bytes
}

const u64le = (n: bigint) => {
  const bytes = new Uint8Array(8)

  new DataView(bytes.buffer).setBigUint64(0, n, true)

  return bytes
}

/** A legacy transaction spending a made-up foreign coin and paying `sats` to `address`. */
function fundingTxHex(address: string, sats: bigint): string {
  const script = host.bitcoinParseAddress(address, host.BitcoinNetwork.Regtest).scriptPubkey

  return bytesToHex(
    concatBytes(
      u32le(2),
      Uint8Array.of(1),
      new Uint8Array(32).fill(7),
      u32le(0),
      Uint8Array.of(0),
      u32le(0xffffffff),
      Uint8Array.of(1),
      u64le(sats),
      Uint8Array.of(script.length),
      script,
      u32le(0),
    ),
  )
}

/** The id of a consensus-encoded transaction: its witness-stripped form, double SHA-256. */
function txidOf(hex: string): string {
  const bytes = hexToBytes(hex)
  let at = 0
  const skip = (length: number) => {
    at += length
  }
  // The fixtures' counts and scripts stay below 0xfd: one-byte compact sizes.
  const count = () => bytes[at++]!
  const segwit = bytes[4] === 0 && bytes[5] === 1

  skip(segwit ? 6 : 4)

  const body = at
  const inputs = count()

  for (let input = 0; input < inputs; input += 1) {
    skip(36)
    skip(count())
    skip(4)
  }

  const outputs = count()

  for (let output = 0; output < outputs; output += 1) {
    skip(8)
    skip(count())
  }

  const stripped = concatBytes(
    bytes.subarray(0, 4),
    bytes.subarray(body, at),
    bytes.subarray(bytes.length - 4),
  )

  return bytesToHex(sha256(sha256(stripped)).reverse())
}

/**
 * The host Bitcoin module with an offline Esplora: a regtest account's first scan finds one coin
 * on its first receive address; broadcasts and full scans are recorded.
 */
function offlineEsplora(): { broadcasts: string[]; fullScans: string[]; native: WalletNative } {
  const broadcasts: string[] = []
  const fullScans: string[] = []

  class OfflineBitcoinEsploraClient {
    constructor(private readonly url: string) {}

    async fullScan(wallet: BitcoinWalletLike) {
      fullScans.push(this.url)

      if (wallet.network() !== host.BitcoinNetwork.Regtest) return

      const { address } = wallet.peekAddress(host.BitcoinKeychain.External, 0)

      wallet.applyUnconfirmed(fundingTxHex(address, FUNDED), 1_000n)
    }

    async sync() {}

    async feeEstimates() {
      return new Map([
        [1, 5_000n],
        [6, 2_000n],
        [144, 1_000n],
      ])
    }

    async broadcast(hex: string) {
      broadcasts.push(hex)

      return txidOf(hex)
    }
  }

  return {
    broadcasts,
    fullScans,
    native: {
      ...host,
      BitcoinEsploraClient: OfflineBitcoinEsploraClient,
    } as unknown as WalletNative,
  }
}

/** Two regtest nodes' Esploras: each tells its genesis block and that it serves Bitcoin. */
const regtestHttp = {
  fetch: (async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : input.toString()

    for (const node of [REGTEST_URL, OTHER_REGTEST_URL]) {
      if (url === `${node}/block-height/0`) return new Response(REGTEST_GENESIS)
      if (url === `${node}/block/${REGTEST_GENESIS}/header`) return new Response(BITCOIN_HEADER)
    }

    throw new TypeError('Nothing listens there.')
  }) as typeof fetch,
}

async function setup() {
  const offline = offlineEsplora()
  const kv = createMemoryKeyValueStore()
  const core = createWalletCore({
    clock: createManualClock(),
    crypto: bunCryptoPort,
    http: regtestHttp,
    kv,
    logger: silent,
    native: offline.native,
    secureKeys: createMemorySecureKeyStore(),
  })

  await core.session.create({ idempotencyKey: 'create-abandon', seedMaterial: ABANDON })

  const draft = createCustomBitcoinChainRecord('Regtest')
  const { chainId } = await core.chains.addChain({
    chain: { ...draft, settings: { ...draft.settings, esploraUrl: REGTEST_URL } },
  })
  const scope: WalletScope = {
    accountGroupId: core.accounts.getState().selectedAccountGroupId,
    chainId,
  }

  return { core, kv, offline, scope }
}

/**
 * Answers every dapp confirmation: connects the selected account, approves the rest with
 * `choice`. Returns the data of each confirmation shown.
 */
function approveEverything(core: WalletCore, choice?: unknown): unknown[] {
  const asked: unknown[] = []

  core.confirmations.subscribe(() => {
    const active = core.confirmations.getActive()

    if (active?.stage === 'outcome') core.confirmations.dismiss(active.id)
    if (active?.stage !== 'review') return

    asked.push(active.request.data)
    core.confirmations.respond(active.id, {
      approved: true,
      ...(hasKind(active.request.data, DAPP_CONNECT_CONFIRMATION_KIND)
        ? {
            result: {
              grantedAccountGroupIds: [core.accounts.getState().selectedAccountGroupId],
              preApproved: {},
            } satisfies DappConnectResult,
          }
        : choice === undefined
          ? {}
          : { result: choice }),
    })
  })

  return asked
}

/** Connects a dapp to the Bitcoin regtest chain; returns how it invokes a method. */
async function connectDapp(core: WalletCore) {
  const session = await core.dapps.request(
    {
      method: 'wallet_createSession',
      params: {
        scopes: {
          [BITCOIN_REGTEST_CHAIN_ID]: {
            methods: ['getAccountAddresses', 'signMessage', 'signPsbt', 'sendTransfer'],
            notifications: ['bip122_addressesChanged'],
          },
        },
      },
    },
    { requester: REQUESTER },
  )
  const invoke = async (method: string, params: unknown) =>
    resultOf(
      await core.dapps.request({
        method: 'wallet_invokeMethod',
        params: {
          chainId: BITCOIN_REGTEST_CHAIN_ID,
          request: { method, params },
          sessionId: session.sessionId,
        },
      }),
    )

  return { invoke, session }
}

function resultOf(invoked: Caip27InvokeMethodResult): unknown {
  if ('error' in invoked) throw new Error(`The method failed: ${invoked.error.message}`)

  return invoked.result.result
}

const foreignAddress = () =>
  new host.BitcoinSigner(OTHER, host.BitcoinNetwork.Regtest, 0).address(
    host.BitcoinKeychain.External,
    0,
  )

describe('a Bitcoin account', () => {
  test("receives on its BIP-84 account of the wallet's phrase (m/84'/0'/N' on mainnet)", async () => {
    const { core } = await setup()
    const [wallet] = core.accounts.getState().wallets
    const first = core.accounts.getState().selectedAccountGroupId

    expect(
      await core.wallet.receiveAddress({
        accountGroupId: first,
        chainId: BITCOIN_MAINNET_CHAIN_ID,
      }),
    ).toEqual({
      address: 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu',
      details: {},
      family: 'bitcoin',
      index: 0,
    })

    const { accountGroups } = await core.accounts.createAccount({ walletId: wallet!.id })
    const second = accountGroups.find(group => group.groupIndex === 1)!

    expect(
      await core.wallet.receiveAddress({
        accountGroupId: second.id,
        chainId: BITCOIN_MAINNET_CHAIN_ID,
      }),
    ).toMatchObject({ address: 'bc1qku0qh0mc00y8tk0n65x2tqw4trlspak0fnjmfz', index: 0 })
  }, 30_000)

  test('the activity says whether the account was scanned since the unlock', async () => {
    const { core, scope } = await setup()
    const read = () => core.wallet.activity(scope, { assetId: null, cursor: null })

    expect(await read()).toMatchObject({ isScanned: false })

    await core.portfolio.refresh(scope)

    expect(await read()).toMatchObject({ isScanned: true })
  })

  test('is scanned, quoted, sent and listed through the wallet facade', async () => {
    const { core, offline, scope } = await setup()
    const portfolio = await core.portfolio.refresh(scope)

    expect(portfolio.error).toBeNull()
    expect(portfolio.data?.assets).toEqual([
      {
        amount: FUNDED.toString(),
        assetId: NATIVE_ASSET,
        decimals: 8,
        details: {},
        family: 'bitcoin',
        isNative: true,
        name: 'Bitcoin',
        symbol: 'BTC',
      },
    ])

    // The first address holds the coin: the next one is offered.
    const receive = await core.wallet.receiveAddress(scope)

    expect(receive.address).toBe(
      new host.BitcoinSigner(ABANDON, host.BitcoinNetwork.Regtest, 0).address(
        host.BitcoinKeychain.External,
        receive.index,
      ),
    )
    expect(receive.index).toBeGreaterThan(0)

    const recipientAddress = foreignAddress()

    expect(
      await core.wallet.parsePaymentInput(
        scope,
        `bitcoin:${recipientAddress.toUpperCase()}?amount=0.0003&label=Shop&lightning=lnbcrt1x`,
      ),
    ).toEqual({
      request: {
        address: recipientAddress,
        amount: '30000',
        details: {},
        family: 'bitcoin',
        label: 'Shop',
        lightning: 'lnbcrt1x',
      },
      status: 'valid',
    })
    expect(
      await core.wallet.parsePaymentInput(scope, 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu'),
    ).toEqual({ status: 'wrong-network' })
    expect(await core.wallet.parsePaymentInput(scope, 'bitcoin:nonsense')).toEqual({
      status: 'invalid',
    })

    const review = await core.wallet.inspectTransfer(scope, { amount: '30000', recipientAddress })

    expect(review).toMatchObject({
      amount: '30000',
      assetId: NATIVE_ASSET,
      recipient: { address: recipientAddress, details: {}, family: 'bitcoin' },
    })
    expect(review.quotes.map(({ details, speed }) => ({ details, speed }))).toEqual([
      { details: { feeRateSatPerKvb: 1_000, targetBlocks: 144 }, speed: 'slow' },
      { details: { feeRateSatPerKvb: 2_000, targetBlocks: 6 }, speed: 'normal' },
      { details: { feeRateSatPerKvb: 5_000, targetBlocks: 1 }, speed: 'fast' },
    ])

    const fast = review.quotes.find(({ speed }) => speed === 'fast')!
    const transfer = { amount: '30000', fee: fast, idempotencyKey: 'send-1', recipientAddress }
    const sent = await core.wallet.sendTransfer(scope, transfer)

    // A repeated confirmation of the same transfer does not pay twice.
    expect(await core.wallet.sendTransfer(scope, transfer)).toEqual(sent)
    expect(offline.broadcasts).toHaveLength(1)
    expect(txidOf(offline.broadcasts[0]!)).toBe(sent.txid)

    const activity = await core.wallet.activity(scope, { assetId: null, cursor: null })

    expect(activity.isScanned).toBe(true)
    expect(activity.nextCursor).toBeNull()
    expect(activity.items).toEqual([
      {
        changes: [{ amount: (-(30_000n + BigInt(fast.fee))).toString(), assetId: NATIVE_ASSET }],
        fee: fast.fee,
        timestamp: null,
        txid: sent.txid,
      },
      {
        changes: [{ amount: FUNDED.toString(), assetId: NATIVE_ASSET }],
        fee: '0',
        timestamp: null,
        txid: expect.any(String),
      },
    ])

    // The sent transaction spent the coin: only its change is left to send.
    const max = await core.wallet.estimateMaxSend(scope, { recipientAddress })

    expect(BigInt(max.maxAmount) + BigInt(max.fee)).toBe(FUNDED - 30_000n - BigInt(fast.fee))
    expect(
      await core.wallet
        .estimateMaxSend(scope, { assetId: `${NATIVE_ASSET}x`, recipientAddress })
        .catch((error: unknown) => error),
    ).toMatchObject({ data: { reason: 'invalid_asset_id' } })
  }, 30_000)

  test('is forgotten with its account group: the vault keeps none of its wallets', async () => {
    const { core, kv } = await setup()
    const [wallet] = core.accounts.getState().wallets
    const { accountGroups } = await core.accounts.createAccount({ walletId: wallet!.id })
    const second = accountGroups.find(group => group.groupIndex === 1)!
    const item = `${SECURE_VAULT_ITEM_STORAGE_PREFIX}${stringToBase64Url(`${BITCOIN_WALLETS_STORAGE_PREFIX}${second.id}`)}`

    await core.portfolio.refresh({ accountGroupId: second.id, chainId: BITCOIN_REGTEST_CHAIN_ID })
    expect(kv.entries.has(item)).toBe(true)

    await core.accounts.removeAccount({ accountGroupId: second.id })
    expect(kv.entries.has(item)).toBe(false)
  }, 30_000)

  test("is scanned anew once its network's Esplora changes: it may serve another signet", async () => {
    const { core, offline, scope } = await setup()

    await core.portfolio.refresh(scope)
    await core.portfolio.refresh(scope)
    expect(offline.fullScans).toEqual([REGTEST_URL])

    const chain = (await core.chains.getState()).chains.find(({ id }) => id === scope.chainId)

    if (chain?.family !== 'bitcoin') throw new Error('The regtest network is missing.')

    await core.chains.updateChain({
      chain: { ...chain, settings: { ...chain.settings, esploraUrl: OTHER_REGTEST_URL } },
    })
    await core.portfolio.refresh(scope)
    expect(offline.fullScans).toEqual([REGTEST_URL, OTHER_REGTEST_URL])
  }, 30_000)
})

describe.if(process.env.WALLET_NATIVE_NETWORK_TESTS === '1')('a signet wallet', () => {
  test('tells Bitcoin signet and Elements backends apart, scans and reads fee estimates', async () => {
    const core = createWalletCore({
      clock: createManualClock(),
      crypto: bunCryptoPort,
      http: { fetch },
      kv: createMemoryKeyValueStore(),
      logger: silent,
      native: host,
      secureKeys: createMemorySecureKeyStore(),
    })

    await core.session.create({
      idempotencyKey: 'create-fresh',
      seedMaterial: keyManagerSecretMaterial.generateMnemonic(bunCryptoPort),
    })

    const signet = createCustomBitcoinChainRecord('Signet')

    // Already there: the backend is identified as the built-in signet.
    expect(
      await rejectionOf(
        core.chains.addChain({
          chain: {
            ...signet,
            settings: { esploraUrl: 'https://mempool.space/signet/api', network: 'signet' },
          },
        }),
      ),
    ).toMatchObject({ chainId: BITCOIN_SIGNET_CHAIN_ID, code: 'chain-exists' })
    expect(
      await rejectionOf(
        core.chains.addChain({
          chain: {
            ...signet,
            settings: {
              esploraUrl: 'https://blockstream.info/liquidtestnet/api',
              network: 'signet',
            },
          },
        }),
      ),
    ).toMatchObject({ code: 'wrong-family' })

    const scope = {
      accountGroupId: core.accounts.getState().selectedAccountGroupId,
      chainId: BITCOIN_SIGNET_CHAIN_ID,
    }
    const portfolio = await core.portfolio.refresh(scope)

    expect(portfolio.error).toBeNull()
    expect(portfolio.data?.assets).toMatchObject([
      { amount: '0', assetId: `${BITCOIN_SIGNET_CHAIN_ID}/slip44:0` },
    ])
    const { address, index } = await core.wallet.receiveAddress(scope)

    expect(address).toStartWith('tb1q')
    expect(index).toBe(0)
    expect(await core.wallet.estimateMaxSend(scope, { recipientAddress: address })).toEqual({
      fee: '0',
      maxAmount: '0',
    })
  }, 120_000)
})

describe('a bip122 dapp on a Bitcoin chain', () => {
  test('reads the account, has messages and PSBTs signed, and the unsent PSBT held', async () => {
    const { core, scope } = await setup()
    const asked = approveEverything(core)

    await core.portfolio.refresh(scope)

    const signer = new host.BitcoinSigner(ABANDON, host.BitcoinNetwork.Regtest, 0)
    const first = signer.address(host.BitcoinKeychain.External, 0)
    const { invoke, session } = await connectDapp(core)

    expect(session.scopes[BITCOIN_REGTEST_CHAIN_ID]?.accounts).toEqual([
      `${BITCOIN_REGTEST_CHAIN_ID}:${first}`,
    ])

    const addresses = (await invoke('getAccountAddresses', {
      account: first,
    })) as BitcoinGetAccountAddressesResult

    expect(addresses[0]).toEqual({ address: first, intention: 'payment', path: "m/84'/1'/0'/0/0" })
    // Only revealed addresses: a later scan watches them, so the dapp's coins on them show.
    expect(addresses.filter(({ path }) => path?.startsWith("m/84'/1'/0'/1/"))).toHaveLength(1)

    const signed = (await invoke('signMessage', { account: first, message: 'Hello World' })) as {
      address: string
      signature: string
    }

    expect(signed.address).toBe(first)
    expect(
      host.bitcoinVerifyMessage(
        first,
        'Hello World',
        Buffer.from(signed.signature, 'hex').toString('base64'),
        host.BitcoinMessageProtocol.Ecdsa,
      ),
    ).toBe(true)

    // The dapp spends the account's coin in a PSBT of its own.
    const dappWallet = new host.BitcoinWallet(signer.descriptors(), host.BitcoinNetwork.Regtest)

    dappWallet.applyUnconfirmed(fundingTxHex(first, FUNDED), 1_000n)

    const psbt = await dappWallet.buildSend({
      feeRateSatPerKvb: 2_000n,
      recipients: [{ address: foreignAddress(), amount: 40_000n }],
      sendAll: false,
    })
    const result = (await invoke('signPsbt', {
      account: first,
      psbt: psbt.toBase64(),
      signInputs: [{ address: first, index: 0 }],
    })) as { psbt: string; txid?: string }

    expect(result.txid).toBeUndefined()
    expect(host.BitcoinPsbt.fromBase64(result.psbt).isFinalized()).toBe(true)
    expect(asked.at(-1)).toMatchObject({
      broadcast: false,
      kind: 'bitcoin.signPsbt',
      signInputs: [0],
      transaction: { fee: psbt.fee().toString(), inputs: [{ amount: '100000', isMine: true }] },
    })
    expect(await core.wallet.heldTransactions.list(scope)).toEqual([
      {
        action: 'Signed transaction',
        at: expect.any(Number),
        holding: [{ amount: FUNDED.toString(), assetId: NATIVE_ASSET }],
        origin: REQUESTER.verified.origin,
        txid: psbt.txid(),
      },
    ])

    // While held, the coin it spends is not offered again: only its change is.
    const change = host.BitcoinPsbt.fromBase64(result.psbt)
    const max = await core.wallet.estimateMaxSend(scope, { recipientAddress: foreignAddress() })

    expect(BigInt(max.maxAmount) + BigInt(max.fee)).toBe(FUNDED - 40_000n - change.fee())

    await core.wallet.heldTransactions.release(scope, psbt.txid())
    expect(await core.wallet.heldTransactions.list(scope)).toEqual([])
  }, 30_000)

  test('sends a transfer at the speed the person picks, labeled with the dapp', async () => {
    const { core, offline, scope } = await setup()
    const asked = approveEverything(core, { speed: 'slow' })
    const { invoke } = await connectDapp(core)
    const recipientAddress = foreignAddress()

    expect(
      await invoke('sendTransfer', { amount: '20000', memo: 'beef', recipientAddress }).catch(
        (error: unknown) => error,
      ),
    ).toMatchObject({ message: expect.stringContaining('OP_RETURN') })

    const { txid } = (await invoke('sendTransfer', { amount: '20000', recipientAddress })) as {
      txid: string
    }
    const review = asked.find(isBitcoinSendTransferConfirmationData)!
    const slow = review.quotes.find(({ speed }) => speed === 'slow')!

    expect(review).toMatchObject({
      amount: '20000',
      network: 'Regtest · regtest',
      recipientAddress,
    })
    expect(offline.broadcasts.map(txidOf)).toEqual([txid])
    expect((await core.wallet.activity(scope, { assetId: null, cursor: null })).items[0]).toEqual({
      changes: [{ amount: (-(20_000n + BigInt(slow.fee))).toString(), assetId: NATIVE_ASSET }],
      fee: slow.fee,
      label: { action: 'Send', origin: REQUESTER.verified.origin },
      timestamp: null,
      txid,
    })
  }, 30_000)
})
