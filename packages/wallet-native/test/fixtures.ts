// Offline fixtures for the host tests: vendored LWK vectors, an abandon wallet
// funded without a server, and the small Elements encoders the extension's
// adapters also hand-roll (PSET maps, raw transaction outputs).

import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'

import {
  Mnemonic,
  Network,
  SecretKey,
  Signer,
  Transaction,
  Update,
  Wollet,
  type NetworkLike,
  type SignerLike,
  type TransactionLike,
  type TxOutSecretsLike,
  type WolletDescriptorLike,
  type WolletLike,
} from './generated'

export const ABANDON =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'

/** Another seed (the BIP-39 "legal winner" vector), for addresses outside the wallet. */
export const OTHER_MNEMONIC =
  'legal winner thank year wave sausage worth useful legal winner thank yellow'

/** A receive address of the OTHER_MNEMONIC wallet on `network`. */
export const foreignAddress = (network: NetworkLike, index = 0) =>
  new Wollet(network, new Signer(new Mnemonic(OTHER_MNEMONIC), network).wpkhSlip77Descriptor(0))
    .address(index)
    .address()

/** The SLIP77 master blinding key of the abandon seed, as in its CT descriptor. */
export const ABANDON_SLIP77 = '9c8e4f05c7711a98c838be228bcb84924d4570ca53f35fa1c793e58841d47023'

export const REGTEST_POLICY_ASSET =
  '5ac9f65c0efcc4775e0baec4ec03abdde22473cd3cf33c0419ca290e0751b225'

const VENDOR = new URL('../vendor/lwk/', import.meta.url).pathname

export const vendored = (path: string): string => readFileSync(VENDOR + path, 'utf8').trim()

export const hex = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex')

export const fromHex = (text: string): Uint8Array => Uint8Array.from(Buffer.from(text, 'hex'))

/** Display-order hex (txids, asset ids) to the internal byte order, and back. */
export const reversedHex = (text: string): Uint8Array => fromHex(text).toReversed()

/** The SLIP77 private blinding key of `scriptPubkey`, the way walletUnblinder derives it. */
export const slip77BlindingKey = (master: string, scriptPubkey: Uint8Array) =>
  SecretKey.fromBytes(
    Uint8Array.from(createHmac('sha256', Buffer.from(master, 'hex')).update(scriptPubkey).digest()),
  )

class Writer {
  readonly #chunks: Uint8Array[] = []

  bytes(bytes: Uint8Array): this {
    this.#chunks.push(bytes)
    return this
  }

  u8(value: number): this {
    return this.bytes(Uint8Array.of(value))
  }

  u32(value: number): this {
    const bytes = new Uint8Array(4)
    new DataView(bytes.buffer).setUint32(0, value, true)
    return this.bytes(bytes)
  }

  u64(value: bigint): this {
    const bytes = new Uint8Array(8)
    new DataView(bytes.buffer).setBigUint64(0, value, true)
    return this.bytes(bytes)
  }

  varint(value: number): this {
    if (value < 0xfd) return this.u8(value)
    if (value <= 0xffff) {
      const bytes = new Uint8Array(3)
      bytes[0] = 0xfd
      new DataView(bytes.buffer).setUint16(1, value, true)
      return this.bytes(bytes)
    }
    return this.u8(0xfe).u32(value)
  }

  varbytes(bytes: Uint8Array): this {
    return this.varint(bytes.length).bytes(bytes)
  }

  finish(): Uint8Array {
    return Uint8Array.from(Buffer.concat(this.#chunks))
  }
}

class Reader {
  #offset = 0

  constructor(readonly bytes: Uint8Array) {}

  get offset(): number {
    return this.#offset
  }

  take(length: number): Uint8Array {
    if (this.#offset + length > this.bytes.length) throw new Error('truncated transaction')
    const taken = this.bytes.subarray(this.#offset, this.#offset + length)
    this.#offset += length
    return taken
  }

  u32(): number {
    return new DataView(this.take(4).slice().buffer).getUint32(0, true)
  }

  varint(): number {
    const prefix = this.take(1)[0]!
    if (prefix < 0xfd) return prefix
    const width = prefix === 0xfd ? 2 : prefix === 0xfe ? 4 : 8
    const view = new DataView(this.take(width).slice().buffer)
    return width === 2
      ? view.getUint16(0, true)
      : width === 4
        ? view.getUint32(0, true)
        : Number(view.getBigUint64(0, true))
  }

  varbytes(): Uint8Array {
    return this.take(this.varint())
  }

  /** A confidential asset, value or nonce: a prefix byte selects its width. */
  confidential(explicitWidth: number): Uint8Array {
    const start = this.#offset
    const prefix = this.take(1)[0]!
    if (prefix === 0) return this.bytes.subarray(start, this.#offset)
    this.take(prefix === 1 ? explicitWidth : 32)
    return this.bytes.subarray(start, this.#offset)
  }
}

/**
 * The input sequences, the consensus encoding of each output (asset, value,
 * nonce, script) and the locktime of a raw transaction. The outputs are what
 * the extension's walletTxOut / txOutAt return.
 */
export function parseTransaction(transactionHex: string) {
  const reader = new Reader(fromHex(transactionHex))
  reader.take(4) // version
  reader.take(1) // witness flag
  const sequences = Array.from({ length: reader.varint() }, () => {
    reader.take(32)
    const vout = reader.u32()
    reader.varbytes()
    const sequence = reader.u32()
    if (vout !== 0xffffffff && (vout & 0x80000000) !== 0) {
      reader.take(64)
      reader.confidential(8)
      reader.confidential(8)
    }
    return sequence
  })
  const txOuts = Array.from({ length: reader.varint() }, () => {
    const start = reader.offset
    reader.confidential(32)
    reader.confidential(8)
    reader.confidential(32)
    reader.varbytes()
    return hex(reader.bytes.subarray(start, reader.offset))
  })
  return { locktime: reader.u32(), sequences, txOuts }
}

export const txOutHexes = (transactionHex: string): string[] =>
  parseTransaction(transactionHex).txOuts

/** An explicit output: asset, value and script, with no nonce. */
export function explicitTxOut(asset: string, value: bigint, scriptPubkey: Uint8Array): Uint8Array {
  const amount = new Uint8Array(8)
  new DataView(amount.buffer).setBigUint64(0, value, false)
  return new Writer()
    .u8(1)
    .bytes(reversedHex(asset))
    .u8(1)
    .bytes(amount)
    .u8(0)
    .varbytes(scriptPubkey)
    .finish()
}

const ELEMENTS_KEY = (subtype: number) => Uint8Array.of(0xfc, 4, 0x70, 0x73, 0x65, 0x74, subtype)

type PsetEntry = [key: Uint8Array, value: Uint8Array]

export type PsetInputDraft = { txid: string; vout: number; witnessUtxo: Uint8Array }

export type PsetOutputDraft = {
  asset: string
  amount: bigint
  scriptPubkey: Uint8Array
  blindingPubkey?: Uint8Array
  blinderIndex?: number
}

/**
 * Encodes an unblinded PSET v2, the shape a dapp hands to the extension's
 * blindAndInspectPset: explicit outputs, some carrying a blinding key.
 */
export function encodePsetV2(inputs: PsetInputDraft[], outputs: PsetOutputDraft[]): string {
  const u32 = (value: number) => new Writer().u32(value).finish()
  const u64 = (value: bigint) => new Writer().u64(value).finish()
  const map = (writer: Writer, entries: PsetEntry[]) => {
    for (const [key, value] of entries) writer.varbytes(key).varbytes(value)
    writer.u8(0)
  }

  const writer = new Writer().bytes(Uint8Array.of(0x70, 0x73, 0x65, 0x74, 0xff))
  map(writer, [
    [Uint8Array.of(0x02), u32(2)],
    [Uint8Array.of(0x04), new Writer().varint(inputs.length).finish()],
    [Uint8Array.of(0x05), new Writer().varint(outputs.length).finish()],
    [Uint8Array.of(0xfb), u32(2)],
  ])
  for (const input of inputs) {
    map(writer, [
      [Uint8Array.of(0x01), input.witnessUtxo],
      [Uint8Array.of(0x0e), reversedHex(input.txid)],
      [Uint8Array.of(0x0f), u32(input.vout)],
    ])
  }
  for (const output of outputs) {
    const entries: PsetEntry[] = [
      [Uint8Array.of(0x03), u64(output.amount)],
      [Uint8Array.of(0x04), output.scriptPubkey],
      [ELEMENTS_KEY(0x02), reversedHex(output.asset)],
    ]
    if (output.blindingPubkey) entries.push([ELEMENTS_KEY(0x06), output.blindingPubkey])
    if (output.blinderIndex !== undefined)
      entries.push([ELEMENTS_KEY(0x08), u32(output.blinderIndex)])
    map(writer, entries)
  }
  return Buffer.from(writer.finish()).toString('base64')
}

type PsetMap = Map<string, Uint8Array>

const PSET_HEADER = '70736574ff'

/**
 * A PSET as its raw key-value maps, the way the extension's PsetMaps edits a
 * PSET the wallet cannot edit through LWK (dropping key origins, adopting
 * signatures).
 */
export class PsetMaps {
  private constructor(
    readonly global: PsetMap,
    readonly inputs: PsetMap[],
    readonly outputs: PsetMap[],
  ) {}

  static parse(base64: string): PsetMaps {
    const bytes = Uint8Array.from(Buffer.from(base64, 'base64'))
    if (hex(bytes.subarray(0, 5)) !== PSET_HEADER) throw new Error('not a PSET')
    const reader = new Reader(bytes)
    reader.take(5)
    const map = () => {
      const entries: PsetMap = new Map()
      for (let length = reader.varint(); length !== 0; length = reader.varint()) {
        const key = hex(reader.take(length))
        entries.set(key, reader.varbytes())
      }
      return entries
    }
    const global = map()
    const count = (key: string) => new Reader(global.get(key)!).varint()
    const inputs = Array.from({ length: count('04') }, map)
    const outputs = Array.from({ length: count('05') }, map)
    return new PsetMaps(global, inputs, outputs)
  }

  /** Drops the key origins LWK uses to recognise wallet inputs and outputs. */
  disown(): this {
    for (const input of this.inputs) dropKeys(input, ['06', '16'])
    for (const output of this.outputs) dropKeys(output, ['02', '07'])
    return this
  }

  toString(): string {
    const writer = new Writer().bytes(fromHex(PSET_HEADER))
    for (const map of [this.global, ...this.inputs, ...this.outputs]) {
      for (const [key, value] of map) writer.varbytes(fromHex(key)).varbytes(value)
      writer.u8(0)
    }
    return Buffer.from(writer.finish()).toString('base64')
  }
}

function dropKeys(map: PsetMap, types: string[]): void {
  for (const key of [...map.keys()]) if (types.includes(key.slice(0, 2))) map.delete(key)
}

/** Whether a PSET input map holds a partial signature (PSBT_IN_PARTIAL_SIG). */
export const isSigned = (input: PsetMap): boolean =>
  [...input.keys()].some(key => key.startsWith('02'))

const BLECH32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'

/**
 * The blinding public key inside a blech32 confidential address, decoded the
 * way the extension's readAddress does (LWK's Address does not expose it).
 */
export function blindingKeyOf(address: string): string {
  const words = Array.from(address.slice(address.lastIndexOf('1') + 1, -12), char =>
    BLECH32.indexOf(char),
  ).slice(1)
  const bytes: number[] = []
  let pending = 0
  let bits = 0
  for (const word of words) {
    pending = (pending << 5) | word
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes.push((pending >> bits) & 0xff)
    }
    pending &= (1 << bits) - 1
  }
  return hex(Uint8Array.from(bytes.slice(0, 33)))
}

/** The `blindingSecretsJson` the Simplex builder takes, from LWK's unblinded secrets. */
export const blindingSecretsJson = (secrets: TxOutSecretsLike): string =>
  JSON.stringify({
    asset: secrets.asset(),
    assetBlindingFactor: secrets.assetBlindingFactor().toString(),
    value: secrets.value().toString(),
    valueBlindingFactor: secrets.valueBlindingFactor().toString(),
  })

const UPDATE_MAGIC = Uint8Array.of(0x89, 0x61, 0xb8, 0xc8)

/** How many receive and change scripts the crafted update registers. */
const SCANNED_SCRIPTS = 20

/** A non-dynafed Elements block header at `height`. */
function blockHeader(height: number, time: number): Uint8Array {
  return new Writer()
    .u32(0x20000000)
    .bytes(new Uint8Array(32))
    .bytes(new Uint8Array(32))
    .u32(time)
    .u32(height)
    .varint(0)
    .varint(0)
    .finish()
}

export type Confirmed = { tx: TransactionLike; height: number; timestamp: number }

/**
 * Builds the update a scanner would return for `wollet`: the transactions,
 * their unblinded wallet outputs (unblinded with `slip77Master`, as a scanner
 * does), the first receive and change scripts and a tip above the transactions.
 */
export function craftUpdate(
  wollet: WolletLike,
  slip77Master: string,
  confirmed: Confirmed[],
): Update {
  const unblinds: [txid: string, vout: number, secrets: TxOutSecretsLike][] = []
  const scripts: [chain: number, index: number, script: Uint8Array][] = []
  for (let index = 0; index < SCANNED_SCRIPTS; index++) {
    scripts.push([0, index, wollet.address(index).address().scriptPubkey().bytes()])
    scripts.push([1, index, wollet.change(index).address().scriptPubkey().bytes()])
  }
  const owned = new Set(scripts.map(([, , script]) => hex(script)))
  for (const { tx } of confirmed) {
    for (const [vout, output] of tx.outputs().entries()) {
      const script = output.scriptPubkey().bytes()
      if (!owned.has(hex(script))) continue
      unblinds.push([
        tx.txid().toString(),
        vout,
        output.unblind(slip77BlindingKey(slip77Master, script)),
      ])
    }
  }

  const writer = new Writer().bytes(UPDATE_MAGIC).u8(2).u64(0n)
  writer.varint(confirmed.length)
  for (const { tx } of confirmed) writer.bytes(tx.toBytes())
  writer.varint(unblinds.length)
  for (const [txid, vout, secrets] of unblinds) {
    writer
      .bytes(reversedHex(txid))
      .u32(vout)
      .bytes(reversedHex(secrets.asset()))
      .bytes(secrets.assetBlindingFactor().toBytes())
      .u64(secrets.value())
      .bytes(secrets.valueBlindingFactor().toBytes())
  }
  writer.varint(confirmed.length)
  for (const { tx, height } of confirmed)
    writer.bytes(reversedHex(tx.txid().toString())).u32(height)
  writer.varint(0)
  writer.varint(confirmed.length)
  for (const { height, timestamp } of confirmed) writer.u32(height).u32(timestamp)
  writer.varint(scripts.length)
  for (const [chain, index, script] of scripts) {
    // A zero blinding key makes LWK derive it from the descriptor.
    writer.varbytes(script).u8(chain).u32(index).bytes(new Uint8Array(33))
  }
  const tipHeight = Math.max(0, ...confirmed.map(({ height }) => height)) + 1
  writer.bytes(blockHeader(tipHeight, 1_700_000_600))
  return new Update(writer.finish())
}

/** The regtest transaction paying the abandon wallet (receive 1 and change 0). */
export const FUNDING_TX_HEX = vendored('lwk_bindings/tests/test_data/tx.hex')

export const FUNDING_HEIGHT = 100

export const FUNDING_TIME = 1_700_000_000

export type FundedWallet = {
  descriptor: WolletDescriptorLike
  funding: TransactionLike
  network: NetworkLike
  signer: SignerLike
  wollet: WolletLike
}

/** The abandon wallet on the default regtest, funded by FUNDING_TX_HEX confirmed at FUNDING_HEIGHT. */
export function fundedRegtestWallet(): FundedWallet {
  const network = Network.regtestDefault()
  const signer = new Signer(new Mnemonic(ABANDON), network)
  const descriptor = signer.wpkhSlip77Descriptor(0)
  const wollet = new Wollet(network, descriptor)
  const funding = Transaction.fromString(FUNDING_TX_HEX)
  wollet.applyUpdate(
    craftUpdate(wollet, ABANDON_SLIP77, [
      { tx: funding, height: FUNDING_HEIGHT, timestamp: FUNDING_TIME },
    ]),
  )
  return { descriptor, funding, network, signer, wollet }
}
