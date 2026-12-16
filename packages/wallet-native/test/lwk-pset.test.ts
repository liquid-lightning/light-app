// Mirrors the extension's dapp PSET adapters
// (apps/extension/src/core/chains/liquid/adapters/lwk/wallet/{blindPset,signPset,WalletCoins}.ts):
// hydrate and blind a dapp PSET, inspect its effect on the wallet, sign and finalize it.

import { describe, expect, test } from 'bun:test'

import {
  ABANDON,
  ABANDON_SLIP77,
  FUNDING_TX_HEX,
  PsetMaps,
  REGTEST_POLICY_ASSET,
  encodePsetV2,
  explicitTxOut,
  fromHex,
  fundedRegtestWallet,
  isSigned,
  slip77BlindingKey,
  txOutHexes,
  vendored,
  type FundedWallet,
} from './fixtures'
import {
  AssetBlindingFactor,
  LwkError,
  Network,
  Pset,
  PsetBuilder,
  SignOptions,
  SmplxSigner,
  TxOutSecrets,
  ValueBlindingFactor,
  Wollet,
  WolletDescriptor,
  type PsetLike,
  type TxOutSecretsLike,
  type WalletTxOutLike,
} from './generated'

/** WalletCoins.secretsOf: the coin's secrets rebuilt from the snapshot strings. */
const secretsOf = (coin: WalletTxOutLike): TxOutSecretsLike => {
  const unblinded = coin.unblinded()
  return unblinded.isExplicit()
    ? TxOutSecrets.fromExplicit(unblinded.asset(), unblinded.value())
    : new TxOutSecrets(
        unblinded.asset(),
        AssetBlindingFactor.fromString(unblinded.assetBlindingFactor().toString()),
        unblinded.value(),
        ValueBlindingFactor.fromString(unblinded.valueBlindingFactor().toString()),
      )
}

/** blindPset's rebuild: copy every input and output into a PsetBuilder and blind the last output. */
async function blindLast(unblinded: PsetLike, secrets: TxOutSecretsLike[]) {
  let builder = PsetBuilder.newV2()
  for (const input of unblinded.inputs()) builder = builder.addInput(input)
  for (const output of unblinded.outputs()) builder = builder.addOutput(output)
  return (
    await builder.blindLast(
      secrets.map((_, index) => index),
      secrets,
    )
  ).build()
}

/** markOwnership: drop every key origin the dapp wrote, then let the wallet add its own. */
async function markOwnership(wallet: FundedWallet, pset: PsetLike) {
  return PsetMaps.parse(
    (
      await wallet.wollet.addDetails(new Pset(PsetMaps.parse(pset.toString()).disown().toString()))
    ).toString(),
  )
}

/** A dapp PSET spending the wallet's 98 750 sat change coin into receive address 0. */
function dappPsetSpendingWalletCoin(wallet: FundedWallet) {
  const coin = wallet.wollet.utxos().find(utxo => utxo.unblinded().value() === 98_750n)!
  const destination = new SmplxSigner(ABANDON, 'regtest')
  const base64 = encodePsetV2(
    [
      {
        txid: coin.outpoint().txid().toString(),
        vout: coin.outpoint().vout(),
        // blindPset hydrates wallet inputs with the coin's raw output.
        witnessUtxo: fromHex(txOutHexes(FUNDING_TX_HEX)[coin.outpoint().vout()]!),
      },
    ],
    [
      {
        amount: 98_000n,
        asset: REGTEST_POLICY_ASSET,
        blinderIndex: 0,
        blindingPubkey: fromHex(destination.blindingPublicKey()),
        scriptPubkey: fromHex(destination.scriptPubkeyHex()),
      },
      { amount: 750n, asset: REGTEST_POLICY_ASSET, scriptPubkey: new Uint8Array() },
    ],
  )
  return { coin, pset: new Pset(base64) }
}

describe('wallet/blindPset.ts and wallet/WalletCoins.ts', () => {
  test('blinds the dapp outputs against a wallet coin, with the coin secrets rebuilt from strings', async () => {
    const wallet = fundedRegtestWallet()
    const { coin, pset } = dappPsetSpendingWalletCoin(wallet)
    const secrets = secretsOf(coin)

    expect(secrets.isExplicit()).toBe(false)
    expect(secrets.value()).toBe(98_750n)
    expect(pset.outputs()[0]!.blinderIndex()).toBe(0)

    const blinded = await blindLast(pset, [secrets])
    const maps = PsetMaps.parse(blinded.toString())
    // Value (fc04pset01) and asset (fc04pset03) commitments now hide output 0.
    expect(maps.outputs[0]!.has('fc047073657401')).toBe(true)
    expect(maps.outputs[0]!.has('fc047073657403')).toBe(true)
    expect(maps.outputs[1]!.has('fc047073657401')).toBe(false)

    // The wallet opens the blinded output with the SLIP77 key of its script.
    const tx = await blinded.extractTx()
    const [payment, fee] = tx.outputs()
    expect(payment!.isPartiallyBlinded()).toBe(true)
    expect(fee!.isFee()).toBe(true)
    expect(
      payment!.unblind(slip77BlindingKey(ABANDON_SLIP77, payment!.scriptPubkey().bytes())).value(),
    ).toBe(98_000n)
  })

  test('blinds against a foreign explicit input with secrets read from its prevout', async () => {
    const network = Network.regtestDefault()
    const foreignScript = fromHex('0014' + '11'.repeat(20))
    const receive = new Wollet(
      network,
      new WolletDescriptor(fundedRegtestWallet().descriptor.toString()),
    )
      .address(0)
      .address()
    const pset = new Pset(
      encodePsetV2(
        [
          {
            txid: '00'.repeat(31) + '01',
            vout: 0,
            witnessUtxo: explicitTxOut(REGTEST_POLICY_ASSET, 10_000n, foreignScript),
          },
        ],
        [
          {
            amount: 9000n,
            asset: REGTEST_POLICY_ASSET,
            blinderIndex: 0,
            blindingPubkey: fromHex(new SmplxSigner(ABANDON, 'regtest').blindingPublicKey()),
            scriptPubkey: receive.scriptPubkey().bytes(),
          },
          { amount: 1000n, asset: REGTEST_POLICY_ASSET, scriptPubkey: new Uint8Array() },
        ],
      ),
    )

    const blinded = await blindLast(pset, [
      TxOutSecrets.fromExplicit(REGTEST_POLICY_ASSET, 10_000n),
    ])
    const [payment] = (await blinded.extractTx()).outputs()
    const opened = payment!.unblind(
      slip77BlindingKey(ABANDON_SLIP77, receive.scriptPubkey().bytes()),
    )

    expect(opened.value()).toBe(9000n)
    expect(opened.asset()).toBe(REGTEST_POLICY_ASSET)
    expect(opened.isExplicit()).toBe(false)
  })

  test('refuses secrets that do not match the inputs, without consuming the builder', async () => {
    const builder = PsetBuilder.newV2()
    const secret = TxOutSecrets.fromExplicit(REGTEST_POLICY_ASSET, 1n)
    let error: unknown
    try {
      await builder.blindLast([0, 1], [secret])
    } catch (caught) {
      error = caught
    }

    expect(LwkError.Generic.instanceOf(error)).toBe(true)
    expect(builder.build().inputs()).toHaveLength(0)
  })
})

describe('wallet/signPset.ts', () => {
  test('inspects the blinded PSET: wallet-owned coins and outputs give the net effect and fee', async () => {
    const wallet = fundedRegtestWallet()
    const { coin, pset } = dappPsetSpendingWalletCoin(wallet)
    const blinded = await wallet.wollet.addDetails(await blindLast(pset, [secretsOf(coin)]))
    const review = await markOwnership(wallet, blinded)

    // The wallet recognises its own input and the output to its receive address 0.
    expect(review.inputs[0]!.size).toBeGreaterThan(PsetMaps.parse(pset.toString()).inputs[0]!.size)
    // An owned input's prevout has no rangeproof in the PSET, so LWK cannot open it:
    // inspectPset disowns it and counts the wallet coin itself.
    for (const input of review.inputs)
      for (const key of [...input.keys()]) if (key.startsWith('06')) input.delete(key)
    const details = await wallet.wollet.psetDetails(new Pset(review.toString()))
    const balances = new Map(details.balance().balances())
    balances.set(
      REGTEST_POLICY_ASSET,
      balances.get(REGTEST_POLICY_ASSET)! - coin.unblinded().value(),
    )

    expect(details.balance().fees()).toEqual(new Map([[REGTEST_POLICY_ASSET, 750n]]))
    expect(balances).toEqual(new Map([[REGTEST_POLICY_ASSET, -750n]]))
    expect(details.balance().recipients()).toHaveLength(0)
    expect(blinded.inputs()[0]!.sighash()).toBe(1)
    expect(blinded.inputs()[0]!.previousTxid().toString()).toBe(coin.outpoint().txid().toString())
    expect(blinded.inputs()[0]!.previousScriptPubkey()?.toString()).toBe(
      coin.scriptPubkey().toString(),
    )
  })

  test('signs the reviewed PSET with the wallet key origins, finalizes it and the wallet holds the result', async () => {
    const wallet = fundedRegtestWallet()
    const { coin, pset } = dappPsetSpendingWalletCoin(wallet)
    const reviewed = await blindLast(pset, [secretsOf(coin)])

    const signing = new Pset((await markOwnership(wallet, reviewed)).toString())
    const signed = await wallet.signer.signWithOptions(
      signing,
      SignOptions.dangerousAllowAnySighash(),
    )
    const signatures = PsetMaps.parse(signed.toString())
    expect(isSigned(signatures.inputs[0]!)).toBe(true)

    // adoptSignatures: the reviewed PSET takes only the new signatures.
    const adopted = PsetMaps.parse(reviewed.toString())
    for (const [key, value] of signatures.inputs[0]!)
      if (key.startsWith('02')) adopted.inputs[0]!.set(key, value)
    const finalized = await wallet.wollet.finalize(new Pset(adopted.toString()))
    const tx = await finalized.extractTx()
    wallet.wollet.applyTransaction(tx)

    expect(wallet.wollet.balance()).toEqual(new Map([[REGTEST_POLICY_ASSET, 99_750n - 750n]]))
    expect(wallet.wollet.transactions()[0]!.txid().toString()).toBe(tx.txid().toString())
  })

  test('cannot finalize an unsigned wallet input, nor sign a PSET without wallet inputs', async () => {
    const wallet = fundedRegtestWallet()
    const { coin, pset } = dappPsetSpendingWalletCoin(wallet)
    const unsigned = await wallet.wollet.addDetails(await blindLast(pset, [secretsOf(coin)]))
    const failure = async (pending: Promise<unknown>) => {
      try {
        await pending
      } catch (error) {
        return LwkError.Generic.instanceOf(error) ? error.inner.msg : String(error)
      }
      throw new Error('expected the call to fail')
    }

    expect(await failure(wallet.wollet.finalize(unsigned))).toContain('CannotFinalize')
    // The dapp PSET before the wallet adds its key origins names no wallet key.
    expect(
      await failure(
        wallet.signer.sign(new Pset(PsetMaps.parse(pset.toString()).disown().toString())),
      ),
    ).toBe('No signature added')
  })
})

describe('PSET details shown in the review', () => {
  // LWK's pset_details vector: a 2-of-2 multisig spend on regtest.
  const pset = new Pset(vendored('lwk_wasm/test_data/pset_details/pset.base64'))
  const wollet = new Wollet(
    Network.regtestDefault(),
    new WolletDescriptor(vendored('lwk_wasm/test_data/pset_details/desc')),
  )

  test('reports the fee, net effect, recipients and issuances of a multisig PSET', async () => {
    const details = await wollet.psetDetails(pset)
    const [recipient] = details.balance().recipients()
    const [issuance] = details.inputsIssuances()

    expect(details.balance().fees()).toEqual(new Map([[REGTEST_POLICY_ASSET, 254n]]))
    expect(details.balance().balances()).toEqual(new Map([[REGTEST_POLICY_ASSET, -1254n]]))
    expect(recipient!.vout()).toBe(0)
    expect(recipient!.value()).toBe(1000n)
    expect(recipient!.asset()).toBe(REGTEST_POLICY_ASSET)
    expect(recipient!.address()?.toString()).toBe(
      'AzpoyU5wJFcfdq6sh5ETbqCBA1oLuoLYk5UGJbYLGj3wKMurrVQiX1Djq67JHFAVt1hA5QVq41iNuVmy',
    )
    expect([issuance!.isNull(), issuance!.isIssuance(), issuance!.isReissuance()]).toEqual([
      true,
      false,
      false,
    ])
    expect(pset.inputs()[0]!.issuance()).toBeUndefined()
  })

  test('addDetails returns an enriched copy and is idempotent', async () => {
    const before = pset.toString()
    const enriched = await wollet.addDetails(pset)

    expect(pset.toString()).toBe(before)
    expect(enriched.toString().length).toBeGreaterThan(before.length)
    expect((await wollet.addDetails(enriched)).toString()).toBe(enriched.toString())
  })
})
