// Mirrors the extension's Simplex adapters
// (apps/extension/src/core/chains/liquid/adapters/smplx/** and adapters/processCtDependencies.ts):
// compile programs, assemble a reviewed draft, estimate its fee keylessly and sign it,
// with wallet coins and secrets read through LWK.

import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'

import {
  ABANDON,
  OTHER_MNEMONIC,
  REGTEST_POLICY_ASSET,
  blindingKeyOf,
  blindingSecretsJson,
  explicitTxOut,
  fromHex,
  fundedRegtestWallet,
  hex,
  parseTransaction,
  txOutHexes,
  type FundedWallet,
} from './fixtures'
import {
  ContractHash,
  SmplxError,
  SmplxProgram,
  SmplxSigner,
  SmplxTransactionBuilder,
  Transaction,
  smplxEstimateStrictFee,
  smplxProgramAbi,
  type SmplxTransactionBuilderLike,
} from './generated'

/** A program that checks the signer's Schnorr signature on its left branch. */
const SIGNED = `fn main() {
    let key: Pubkey = param::KEY;
    let signature: Signature = witness::SIGNATURE;

    match witness::PATH {
        Left(unit: ()) => jet::bip_0340_verify((key, jet::sig_all_hash()), signature),
        Right(unit: ()) => {},
    }
}`

/** The cold branch reads witness `A`, the hot branch witness `B`. */
const COLD_OR_HOT = `fn main() {
    match witness::PATH {
        Left(cold: ()) => assert!(jet::eq_32(witness::A, 0)),
        Right(hot: ()) => assert!(jet::eq_32(witness::B, 0)),
    }
}`

const FUNDING_TXID = '9596d259270ef5bac0020435e6d859aea633409483ba64e232b8ba04ce288668'

// Liquid issuances (txid, vout, contract hash, asset, token) from the Simplex chain vectors.
const ON_CHAIN = [
  [
    '9596d259270ef5bac0020435e6d859aea633409483ba64e232b8ba04ce288668',
    0,
    '3c7f0a53c2ff5b99590620d7f6604a7a3a7bfbaaa6aa61f7bfc7833ca03cde82',
    'ce091c998b83c78bb71a632313ba3760f1763d9cfcffae02258ffa9865a37bd2',
    '59fe4d2127ba9f16bd6850a3e6271a166e7ed2e1669f6c107d655791c94ee98f',
  ],
  [
    'fc2535f2e4fc2ef1d19b832248e3edc2c3f4c4e3ee9c2bc51777bd738a6f9582',
    10,
    'd6cb01732239e8c317699c33ef525a8a1419ebf9a2ad318edbf8135f1665a773',
    '123465c803ae336c62180e52d94ee80d80828db54df9bedbb9860060f49de2eb',
    '2f7179e260a8046f02be25dec6abcf0a2c1bd3e6e13dd29ed67570e1e71a55b7',
  ],
] as const

const keyArgument = (schnorrPublicKey: string) =>
  JSON.stringify({ KEY: { type: 'u256', value: `0x${schnorrPublicKey}` } })

const LEFT_PATH = JSON.stringify({ PATH: { type: 'Either<(), ()>', value: 'Left(())' } })

const smplxFailure = async (pending: Promise<unknown>): Promise<string> => {
  try {
    await pending
  } catch (error) {
    if (SmplxError.Generic.instanceOf(error)) return error.inner.msg
    throw error
  }
  throw new Error('expected the call to fail')
}

describe('smplx/compileProgramWithSmplx.ts', () => {
  const signer = new SmplxSigner(ABANDON, 'liquidtestnet')

  test('compiles a parameterised program to its address, CMR, script and tapleaf hash', async () => {
    const program = new SmplxProgram(SIGNED, keyArgument(signer.schnorrPublicKey()))
    const scriptPubkey = await program.scriptPubkey('liquidtestnet')

    expect(await program.trAddress('liquidtestnet')).toMatch(/^tex1p[0-9a-z]{58}$/)
    expect(await program.trAddress('regtest')).toMatch(/^ert1p/)
    expect(scriptPubkey).toMatch(/^5120[0-9a-f]{64}$/)
    expect(await program.tapleafHash()).toMatch(/^[0-9a-f]{64}$/)
    // createSmplxScriptHasher: the script hash is the SHA-256 of the script.
    expect(await program.scriptHash('liquidtestnet')).toBe(
      createHash('sha256').update(fromHex(scriptPubkey)).digest('hex'),
    )

    // Another key is another program.
    const other = new SmplxProgram(
      SIGNED,
      keyArgument(new SmplxSigner(OTHER_MNEMONIC, 'liquidtestnet').schnorrPublicKey()),
    )
    expect(await other.cmr()).not.toBe(await program.cmr())
    expect(await other.trAddress('liquidtestnet')).not.toBe(
      await program.trAddress('liquidtestnet'),
    )
  })

  test('state leaves move the address of a program but not the program', async () => {
    const plain = new SmplxProgram(COLD_OR_HOT)
    const stateful = new SmplxProgram(COLD_OR_HOT, undefined, JSON.stringify(['11'.repeat(32)]))

    expect(await stateful.cmr()).toBe(await plain.cmr())
    expect(await stateful.trAddress('liquidtestnet')).not.toBe(
      await plain.trAddress('liquidtestnet'),
    )
  })

  test('createSmplxProgramAbi reads parameter and witness types; a broken source is refused', async () => {
    expect(JSON.parse(await smplxProgramAbi(SIGNED))).toEqual({
      parameters: { KEY: 'u256' },
      witnesses: { PATH: 'Either<(), ()>', SIGNATURE: '[u8; 64]' },
    })
    expect(await smplxFailure(smplxProgramAbi('fn main('))).toStartWith('Program does not compile')
    expect(await smplxFailure(new SmplxProgram('fn main(').cmr())).toStartWith(
      'Program does not compile',
    )
  })
})

describe('smplx/assembleReviewedTransaction.ts and smplx/smplxContractTools.ts', () => {
  const signer = new SmplxSigner(ABANDON, 'regtest')

  /** A draft spending a 50 000 sat program coin locked to `signer`'s key, paying `amount` back. */
  const signedProgramDraft = async (amount: bigint): Promise<SmplxTransactionBuilderLike> => {
    const argumentsJson = keyArgument(signer.schnorrPublicKey())
    const script = await new SmplxProgram(SIGNED, argumentsJson).scriptPubkey('regtest')
    const builder = new SmplxTransactionBuilder()
    builder.setLocktimeHeight(150)
    builder.addProgramInput(
      FUNDING_TXID,
      0,
      hex(explicitTxOut(REGTEST_POLICY_ASSET, 50_000n, fromHex(script))),
      SIGNED,
      argumentsJson,
      LEFT_PATH,
      'SIGNATURE',
    )
    builder.setInputSequence(0, 0xfffffffe)
    builder.addOutput(signer.scriptPubkeyHex(), amount, REGTEST_POLICY_ASSET)
    return builder
  }

  test('the keyless estimate is the fee the signer pays when the draft leaves it as surplus', async () => {
    const fee = await smplxEstimateStrictFee(await signedProgramDraft(50_000n), 'regtest', 100)
    const signed = await signer.finalizeStrictFee(await signedProgramDraft(50_000n - fee), 100)
    const tx = parseTransaction(signed.hex)

    expect(fee).toBeGreaterThan(0n)
    expect(signed.feeSats).toBe(fee)
    // sentTransactions.remember reads the txid back through LWK.
    expect(Transaction.fromString(signed.hex).txid().toString()).toBe(signed.txid)
    expect(tx.locktime).toBe(150)
    expect(tx.sequences).toEqual([0xfffffffe])
    expect(tx.txOuts).toEqual([
      hex(explicitTxOut(REGTEST_POLICY_ASSET, 50_000n - fee, fromHex(signer.scriptPubkeyHex()))),
      hex(explicitTxOut(REGTEST_POLICY_ASSET, fee, new Uint8Array())),
    ])
  })

  test('refuses a surplus below the estimated fee', async () => {
    const fee = await smplxEstimateStrictFee(await signedProgramDraft(50_000n), 'regtest', 100)

    expect(
      await smplxFailure(
        signer.finalizeStrictFee(await signedProgramDraft(50_000n - fee + 1n), 100),
      ),
    ).toContain('Not enough fee')
  })

  test('a signer whose key the program does not name cannot spend it', async () => {
    const fee = await smplxEstimateStrictFee(await signedProgramDraft(50_000n), 'regtest', 100)
    const stranger = new SmplxSigner(OTHER_MNEMONIC, 'regtest')

    // The program's signature check (a jet) fails on the stranger's signature.
    expect(
      await smplxFailure(stranger.finalizeStrictFee(await signedProgramDraft(50_000n - fee), 100)),
    ).toContain('Program input 0 did not execute')
  })

  test('unused witnesses let a two-branch program spend one branch', async () => {
    const script = await new SmplxProgram(COLD_OR_HOT).scriptPubkey('regtest')
    const builder = new SmplxTransactionBuilder()
    builder.addProgramInput(
      FUNDING_TXID,
      0,
      hex(explicitTxOut(REGTEST_POLICY_ASSET, 50_000n, fromHex(script))),
      COLD_OR_HOT,
      undefined,
      JSON.stringify({
        A: { type: 'u32', value: '0' },
        PATH: { type: 'Either<(), ()>', value: 'Left(())' },
      }),
    )
    builder.addOutput(signer.scriptPubkeyHex(), 49_000n, REGTEST_POLICY_ASSET)

    expect(await smplxFailure(smplxEstimateStrictFee(builder, 'regtest', 100))).toStartWith(
      'Could not estimate the transaction fee',
    )
    await builder.setUnusedWitnesses(0, ['B'])
    expect(await smplxEstimateStrictFee(builder, 'regtest', 100)).toBeGreaterThan(0n)
  })

  test('issuance inputs report the Liquid asset and token ids of their outpoint and contract', () => {
    const spent = hex(explicitTxOut(REGTEST_POLICY_ASSET, 1000n, fromHex('0014' + '22'.repeat(20))))
    const [native, program] = ON_CHAIN
    const builder = new SmplxTransactionBuilder()

    const issued = builder.addIssuanceInput(native[0], native[1], spent, 1000n, 1n, native[2])
    const programIssued = builder.addProgramIssuanceInput(
      program[0],
      program[1],
      spent,
      COLD_OR_HOT,
      undefined,
      undefined,
      undefined,
      1000n,
      0n,
      program[2],
    )

    expect([issued.assetId, issued.inflationAssetId]).toEqual([native[3], native[4]])
    expect([programIssued.assetId, programIssued.inflationAssetId]).toEqual([
      program[3],
      program[4],
    ])
    expect(builder.inputCount()).toBe(2)
    // The contract hash LWK computes for a registry entry is the hex the builder takes.
    expect(ContractHash.fromString(native[2]).toString()).toBe(native[2])
    expect(() => builder.addIssuanceInput(native[0], 1, spent, 0n, 0n)).toThrow()
  })
})

describe('adapters/processCtDependencies.ts: LWK wallet coins spent through Simplex', () => {
  /** The wallet coin holding `value`, as the builder's input arguments. */
  const coinInput = (wallet: FundedWallet, value: bigint) => {
    const coin = wallet.wollet.utxos().find(utxo => utxo.unblinded().value() === value)!
    const txid = coin.outpoint().txid().toString()
    const vout = coin.outpoint().vout()
    const transactionHex = wallet.wollet
      .transactions()
      .find(walletTx => walletTx.txid().toString() === txid)!
      .tx()
      .toString()
    return {
      derivationPath: `${coin.extInt()}/${coin.wildcardIndex()}`,
      secrets: blindingSecretsJson(coin.unblinded()),
      txOut: txOutHexes(transactionHex)[vout]!,
      txid,
      vout,
    }
  }

  test('the Simplex signer holds the keys of the LWK wallet first address', () => {
    const { wollet } = fundedRegtestWallet()
    const signer = new SmplxSigner(ABANDON, 'regtest')
    const first = wollet.address(0).address()

    expect(signer.confidentialAddress()).toBe(first.toString())
    expect(signer.address()).toBe(first.toUnconfidential().toString())
    expect(signer.scriptPubkeyHex()).toBe(first.scriptPubkey().toString())
    expect(signer.blindingPublicKey()).toBe(blindingKeyOf(first.toString()))
  })

  test('spends a confidential wallet coin and the wallet recognises every output', async () => {
    const wallet = fundedRegtestWallet()
    const signer = new SmplxSigner(ABANDON, 'regtest')
    const coin = coinInput(wallet, 98_750n)
    const destination = wallet.wollet.address(3).address().toString()

    const builder = new SmplxTransactionBuilder()
    builder.addInput(coin.txid, coin.vout, coin.txOut, coin.secrets, coin.derivationPath)
    // readAddress: the destination script and blinding key come from the address text.
    builder.addOutput(
      wallet.wollet.address(3).address().scriptPubkey().toString(),
      50_000n,
      REGTEST_POLICY_ASSET,
      blindingKeyOf(destination),
    )
    const signed = await signer.finalizeStrict(builder, 100)
    const tx = Transaction.fromString(signed.hex)
    wallet.wollet.applyTransaction(tx)

    expect(tx.txid().toString()).toBe(signed.txid)
    // Payment and change both return to the wallet: only the fee leaves.
    expect(wallet.wollet.balance()).toEqual(
      new Map([[REGTEST_POLICY_ASSET, 99_750n - signed.feeSats]]),
    )
    const received = wallet.wollet
      .utxos()
      .find(utxo => utxo.outpoint().txid().toString() === signed.txid && utxo.wildcardIndex() === 3)
    expect(received?.unblinded().value()).toBe(50_000n)
  })

  test('issues an asset and reissues it from the blinded token the wallet holds', async () => {
    const wallet = fundedRegtestWallet()
    const signer = new SmplxSigner(ABANDON, 'regtest')
    const home = { blindingKey: signer.blindingPublicKey(), script: signer.scriptPubkeyHex() }

    const coin = coinInput(wallet, 98_750n)
    const issuing = new SmplxTransactionBuilder()
    const issued = issuing.addIssuanceInput(
      coin.txid,
      coin.vout,
      coin.txOut,
      1000n,
      1n,
      undefined,
      coin.secrets,
      coin.derivationPath,
    )
    issuing.addOutput(home.script, 1000n, issued.assetId, home.blindingKey)
    issuing.addOutput(home.script, 1n, issued.inflationAssetId, home.blindingKey)
    const issuance = await signer.finalizeStrict(issuing, 100)
    wallet.wollet.applyTransaction(Transaction.fromString(issuance.hex))

    expect(wallet.wollet.transactions()[0]!.type()).toBe('issuance')
    expect(wallet.wollet.balance().get(issued.assetId)).toBe(1000n)
    expect(wallet.wollet.balance().get(issued.inflationAssetId)).toBe(1n)

    // The token output is blinded, so its secrets carry the reissuance nonce.
    const token = wallet.wollet
      .utxos()
      .find(utxo => utxo.unblinded().asset() === issued.inflationAssetId)!
    const fees = wallet.wollet
      .utxos()
      .find(
        utxo =>
          utxo.outpoint().txid().toString() === issuance.txid &&
          utxo.unblinded().asset() === REGTEST_POLICY_ASSET,
      )!
    const reissuing = new SmplxTransactionBuilder()
    const reissued = reissuing.addReissuanceInput(
      issuance.txid,
      token.outpoint().vout(),
      txOutHexes(issuance.hex)[token.outpoint().vout()]!,
      500n,
      issued.assetEntropy,
      blindingSecretsJson(token.unblinded()),
      `${token.extInt()}/${token.wildcardIndex()}`,
    )
    const fee = coinInput(wallet, fees.unblinded().value())
    reissuing.addInput(fee.txid, fee.vout, fee.txOut, fee.secrets, fee.derivationPath)
    reissuing.addOutput(home.script, 1n, issued.inflationAssetId, home.blindingKey)
    reissuing.addOutput(home.script, 500n, issued.assetId, home.blindingKey)
    const reissuance = await signer.finalizeStrict(reissuing, 100)
    wallet.wollet.applyTransaction(Transaction.fromString(reissuance.hex))

    // Both are unconfirmed, and LWK does not order unconfirmed transactions.
    const typeOf = (txid: string) =>
      wallet.wollet
        .transactions()
        .find(walletTx => walletTx.txid().toString() === txid)
        ?.type()
    expect(reissued.assetId).toBe(issued.assetId)
    expect(typeOf(issuance.txid)).toBe('issuance')
    expect(typeOf(reissuance.txid)).toBe('reissuance')
    expect(wallet.wollet.balance().get(issued.assetId)).toBe(1500n)
    expect(wallet.wollet.balance().get(issued.inflationAssetId)).toBe(1n)
    expect(wallet.wollet.balance().get(REGTEST_POLICY_ASSET)).toBe(
      99_750n - issuance.feeSats - reissuance.feeSats,
    )
  })
})
