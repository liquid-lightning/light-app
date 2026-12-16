// The Bitcoin crate through the generated napi bindings: BIP-84 keys, the
// watch-only BDK wallet funded offline, PSBT signing, messages and the
// persisted changeset. The Esplora cases run only with
// WALLET_NATIVE_NETWORK_TESTS=1.

import { describe, expect, test } from 'bun:test'

import { ABANDON, OTHER_MNEMONIC, hex } from './fixtures'
import {
  BitcoinError,
  BitcoinEsploraClient,
  BitcoinKeychain,
  BitcoinMessageProtocol,
  BitcoinNetwork,
  BitcoinPsbt,
  BitcoinScriptType,
  BitcoinSigner,
  BitcoinWallet,
  bitcoinParseAddress,
  bitcoinVerifyMessage,
  type BitcoinSendRequest,
} from './generated'

const ONLINE = process.env.WALLET_NATIVE_NETWORK_TESTS === '1'
const SIGNET_ESPLORA = 'https://mempool.space/signet/api'
const SIGNET_GENESIS = '00000008819873e925422c1ff0f99f7cc9bbb232af63a077a480a3633bee1ef6'
const NETWORK = BitcoinNetwork.Regtest

const caught = (run: () => unknown): unknown => {
  try {
    run()
  } catch (error) {
    return error
  }
  throw new Error('expected the call to throw')
}

const rejected = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => {
      throw new Error('expected the call to reject')
    },
    (error: unknown) => error,
  )

const compactSize = (n: number) => {
  if (n >= 0xfd) throw new Error('fixture scripts and counts stay below 0xfd')
  return Uint8Array.of(n)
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

/**
 * A legacy-serialized transaction spending a made-up foreign outpoint and
 * paying `sats` to each address: what a wallet sees when it receives coins.
 */
function fundingTxHex(payments: [address: string, sats: bigint][], seed: number): string {
  const parts: Uint8Array[] = [
    u32le(2),
    compactSize(1),
    new Uint8Array(32).fill(seed),
    u32le(0),
    compactSize(0),
    u32le(0xffffffff),
    compactSize(payments.length),
  ]
  for (const [address, sats] of payments) {
    const script = bitcoinParseAddress(address, NETWORK).scriptPubkey
    parts.push(u64le(sats), compactSize(script.length), script)
  }
  parts.push(u32le(0))
  return hex(Uint8Array.from(parts.flatMap(part => [...part])))
}

const foreignAddress = () =>
  new BitcoinSigner(OTHER_MNEMONIC, NETWORK, 0).address(BitcoinKeychain.External, 0)

const sendRequest = (amount: bigint, sendAll = false): BitcoinSendRequest => ({
  feeRateSatPerKvb: 2_000n,
  recipients: [{ address: foreignAddress(), amount }],
  sendAll,
})

/** The abandon account 0 on regtest with 100,000 unconfirmed sats on receive 0. */
function fundedWallet() {
  const signer = new BitcoinSigner(ABANDON, NETWORK, 0)
  const wallet = new BitcoinWallet(signer.descriptors(), NETWORK)
  const receive = wallet.nextUnusedAddress(BitcoinKeychain.External)
  expect(receive.index).toBe(0)
  expect(wallet.applyUnconfirmed(fundingTxHex([[receive.address, 100_000n]], 1), 1_000n)).toBe(true)
  return { signer, wallet }
}

describe('keys', () => {
  test('derives the BIP-84 account of the abandon phrase', () => {
    const mainnet = new BitcoinSigner(ABANDON, BitcoinNetwork.Mainnet, 0)
    expect(mainnet.fingerprint()).toBe('73c5da0a')
    expect(mainnet.descriptors().external).toStartWith(
      'wpkh([73c5da0a/84h/0h/0h]xpub6CatWdiZiodmUeTDp8LT5or8nmbKNcuyvz7WyksVFkKB4RHwCD3XyuvPEbvqAQY3rAPshWcMLoP2fMFMKHPJ4ZeZXYVUhLv1VMrjPC7PW6V/0/*)#',
    )
    expect(mainnet.address(BitcoinKeychain.External, 0)).toBe(
      'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu',
    )
    expect(mainnet.address(BitcoinKeychain.Internal, 0)).toBe(
      'bc1q8c6fshw2dlwun7ekn9qwf37cu2rn755upcp6el',
    )
    expect(
      new BitcoinSigner(ABANDON, BitcoinNetwork.Mainnet, 1).descriptors().external,
    ).toStartWith('wpkh([73c5da0a/84h/0h/1h]xpub')
    expect(new BitcoinSigner(ABANDON, BitcoinNetwork.Signet, 0).descriptors().internal).toStartWith(
      'wpkh([73c5da0a/84h/1h/0h]tpubDC8msFGeGuwnKG9Upg7DM2b4DaRqg3CUZa5g8v2SRQ6K4NSkxUgd7HsL2XVWbVm39yBA4LAxysQAm397zwQSQoQgewGiYZqrA9DsP4zbQ1M/1/*)#',
    )
  })

  test('rejects an invalid phrase or account without echoing the phrase', () => {
    const invalid = caught(
      () => new BitcoinSigner(ABANDON.replace('about', 'abandon'), BitcoinNetwork.Mainnet, 0),
    )
    expect(BitcoinError.InvalidMnemonic.instanceOf(invalid)).toBe(true)
    expect(String(invalid)).not.toContain('abandon')
    expect(
      BitcoinError.InvalidArgument.instanceOf(
        caught(() => new BitcoinSigner(ABANDON, BitcoinNetwork.Mainnet, 2 ** 31)),
      ),
    ).toBe(true)
  })

  test('parses addresses and tells a wrong network from an invalid one', () => {
    const parsed = bitcoinParseAddress(
      'BC1QCR8TE4KR609GCAWUTMRZA0J4XV80JY8Z306FYU',
      BitcoinNetwork.Mainnet,
    )
    expect(parsed.address).toBe('bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu')
    expect(parsed.scriptType).toBe(BitcoinScriptType.P2wpkh)
    const wrong = caught(() => bitcoinParseAddress(parsed.address, BitcoinNetwork.Signet))
    expect(BitcoinError.WrongNetwork.instanceOf(wrong)).toBe(true)
    expect(
      BitcoinError.InvalidAddress.instanceOf(
        caught(() => bitcoinParseAddress('not an address', BitcoinNetwork.Mainnet)),
      ),
    ).toBe(true)
  })

  test('signs and verifies ECDSA and BIP-322 messages', async () => {
    const signer = new BitcoinSigner(ABANDON, BitcoinNetwork.Mainnet, 0)
    const address = signer.address(BitcoinKeychain.External, 0)
    for (const protocol of [BitcoinMessageProtocol.Ecdsa, BitcoinMessageProtocol.Bip322Simple]) {
      const signature = await signer.signMessage(
        'Hello World',
        BitcoinKeychain.External,
        0,
        protocol,
      )
      expect(bitcoinVerifyMessage(address, 'Hello World', signature, protocol)).toBe(true)
      expect(bitcoinVerifyMessage(address, 'Hello World!', signature, protocol)).toBe(false)
      expect(
        bitcoinVerifyMessage(
          signer.address(BitcoinKeychain.External, 1),
          'Hello World',
          signature,
          protocol,
        ),
      ).toBe(false)
    }
    const ecdsa = await signer.signMessage(
      'Hello World',
      BitcoinKeychain.External,
      0,
      BitcoinMessageProtocol.Ecdsa,
    )
    // BIP-137 header of a P2WPKH address.
    expect(Buffer.from(ecdsa, 'base64')[0]).toBeWithin(39, 43)
  })
})

describe('wallet', () => {
  test('builds, signs, finalizes and extracts a send', async () => {
    const { signer, wallet } = fundedWallet()
    expect(wallet.balance()).toMatchObject({ total: 100_000n, untrustedPending: 100_000n })

    const psbt = await wallet.buildSend(sendRequest(30_000n))
    const details = wallet.psbtDetails(psbt)
    expect(details.inputs).toHaveLength(1)
    expect(details.inputs[0]).toMatchObject({ amount: 100_000n, isMine: true })
    expect(details.outputs.find(output => !output.isMine)).toMatchObject({
      address: foreignAddress(),
      amount: 30_000n,
    })
    expect(details.outputs.find(output => output.isMine)?.keychain).toBe(BitcoinKeychain.Internal)
    expect(details.fee).toBe(psbt.fee())
    expect(Number(psbt.feeRateSatPerKvb())).toBeWithin(1_980, 2_100)
    expect(BitcoinError.InvalidPsbt.instanceOf(caught(() => psbt.extractTxHex()))).toBe(true)

    // The PSBT survives its base64 form.
    const copy = BitcoinPsbt.fromBase64(psbt.toBase64())
    expect(copy.txid()).toBe(psbt.txid())

    const signed = await signer.signPsbt(copy, undefined, undefined)
    expect(signed.isFinalized()).toBe(true)
    expect(signed.txid()).toBe(psbt.txid())
    expect(wallet.applyUnconfirmed(signed.extractTxHex(), 2_000n)).toBe(true)

    const fee = psbt.fee()
    expect(wallet.balance()).toMatchObject({
      total: 70_000n - fee,
      trustedPending: 70_000n - fee,
      untrustedPending: 0n,
    })
    const [sent, received] = wallet.transactions()
    expect(sent).toMatchObject({ fee, lastSeen: 2_000n, sent: 100_000n, txid: psbt.txid() })
    expect(received).toMatchObject({ received: 100_000n, sent: 0n })
    expect(wallet.listUnspent()).toHaveLength(1)

    // Replace it at a higher rate.
    const bump = await wallet.buildFeeBump(psbt.txid(), 5_000n)
    expect(bump.fee()).toBeGreaterThan(fee)
    const bumped = await signer.signPsbt(bump, undefined, undefined)
    expect(wallet.applyUnconfirmed(bumped.extractTxHex(), 3_000n)).toBe(true)
    expect(wallet.transactions()[0].txid).toBe(bump.txid())
  })

  test('sends everything to one recipient', async () => {
    const { signer, wallet } = fundedWallet()
    const psbt = await wallet.buildSend(sendRequest(0n, true))
    const { outputs } = wallet.psbtDetails(psbt)
    expect(outputs).toHaveLength(1)
    expect(outputs[0].amount + psbt.fee()).toBe(100_000n)
    expect((await signer.signPsbt(psbt, undefined, undefined)).extractTxHex()).toBeString()
  })

  test('reports insufficient funds, dust, wrong networks and bad fee rates', async () => {
    const { wallet } = fundedWallet()
    const short = await rejected(wallet.buildSend(sendRequest(200_000n)))
    expect(BitcoinError.InsufficientFunds.instanceOf(short)).toBe(true)
    if (BitcoinError.InsufficientFunds.instanceOf(short)) {
      expect(short.inner.available).toBe(100_000n)
      expect(short.inner.needed).toBeGreaterThan(200_000n)
    }
    expect(BitcoinError.Dust.instanceOf(await rejected(wallet.buildSend(sendRequest(100n))))).toBe(
      true,
    )
    const mainnet = {
      ...sendRequest(10_000n),
      recipients: [{ address: 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu', amount: 10_000n }],
    }
    expect(BitcoinError.WrongNetwork.instanceOf(await rejected(wallet.buildSend(mainnet)))).toBe(
      true,
    )
    expect(
      BitcoinError.InvalidFeeRate.instanceOf(
        await rejected(wallet.buildSend({ ...sendRequest(10_000n), feeRateSatPerKvb: 0n })),
      ),
    ).toBe(true)
  })

  test('signs only the inputs of its account, and only the listed ones', async () => {
    const { signer, wallet } = fundedWallet()
    const psbt = await wallet.buildSend(sendRequest(10_000n))
    const otherAccount = new BitcoinSigner(ABANDON, NETWORK, 1)
    expect(
      BitcoinError.Signing.instanceOf(
        await rejected(otherAccount.signPsbt(psbt, undefined, undefined)),
      ),
    ).toBe(true)
    expect(
      BitcoinError.Signing.instanceOf(await rejected(otherAccount.signPsbt(psbt, [0], undefined))),
    ).toBe(true)
    expect(
      BitcoinError.InvalidArgument.instanceOf(
        await rejected(signer.signPsbt(psbt, [1], undefined)),
      ),
    ).toBe(true)
    expect((await signer.signPsbt(psbt, [0], undefined)).isFinalized()).toBe(true)
  })

  test('cancel releases the reserved change address', async () => {
    const { wallet } = fundedWallet()
    const changeOf = (psbt: BitcoinPsbt) =>
      wallet.psbtDetails(psbt).outputs.find(output => output.keychain === BitcoinKeychain.Internal)
        ?.address
    const first = await wallet.buildSend(sendRequest(10_000n))
    const second = await wallet.buildSend(sendRequest(10_000n))
    expect(changeOf(second)).not.toBe(changeOf(first))
    wallet.cancel(second)
    wallet.cancel(first)
    expect(changeOf(await wallet.buildSend(sendRequest(10_000n)))).toBe(changeOf(first))
  })

  test('round-trips through the changeset', async () => {
    const { signer, wallet } = fundedWallet()
    const next = wallet.nextUnusedAddress(BitcoinKeychain.External)
    expect(next.index).toBe(1)
    const signed = await signer.signPsbt(
      await wallet.buildSend(sendRequest(10_000n)),
      undefined,
      undefined,
    )
    wallet.applyUnconfirmed(signed.extractTxHex(), 2_000n)

    const json = wallet.changesetJson()
    expect(json).not.toContain('prv')
    const loaded = BitcoinWallet.load(json, signer.descriptors(), NETWORK)
    expect(loaded.balance()).toEqual(wallet.balance())
    expect(loaded.transactions()).toEqual(wallet.transactions())
    expect(loaded.listUnspent()).toEqual(wallet.listUnspent())
    expect(loaded.lastRevealedIndex(BitcoinKeychain.External)).toBe(1)
    expect(loaded.lastRevealedIndex(BitcoinKeychain.Internal)).toBe(
      wallet.lastRevealedIndex(BitcoinKeychain.Internal),
    )
    expect(loaded.isMine(next.address)).toBe(true)

    const otherAccount = new BitcoinSigner(ABANDON, NETWORK, 1).descriptors()
    expect(
      BitcoinError.Persistence.instanceOf(
        caught(() => BitcoinWallet.load(json, otherAccount, NETWORK)),
      ),
    ).toBe(true)
    expect(
      BitcoinError.Persistence.instanceOf(
        caught(() => BitcoinWallet.load(json, signer.descriptors(), BitcoinNetwork.Signet)),
      ),
    ).toBe(true)
  })
})

describe('esplora', () => {
  test.skipIf(!ONLINE)(
    'scans a fresh signet account and reads fees and the genesis hash',
    async () => {
      const client = new BitcoinEsploraClient(SIGNET_ESPLORA)
      expect(await client.genesisHash()).toBe(SIGNET_GENESIS)
      const tip = await client.tipHeight()
      expect(tip).toBeGreaterThan(0)
      const estimates = await client.feeEstimates()
      expect(estimates.get(1)).toBeGreaterThan(0n)

      const signer = new BitcoinSigner(ABANDON, BitcoinNetwork.Signet, 4_242)
      const wallet = new BitcoinWallet(signer.descriptors(), BitcoinNetwork.Signet)
      await client.fullScan(wallet, 5)
      expect(wallet.tipHeight()).toBeGreaterThanOrEqual(tip)
      expect(wallet.balance().total).toBe(0n)
      await client.sync(wallet)
      expect(
        BitcoinWallet.load(
          wallet.changesetJson(),
          signer.descriptors(),
          BitcoinNetwork.Signet,
        ).tipHeight(),
      ).toBe(wallet.tipHeight())
    },
    120_000,
  )
})
