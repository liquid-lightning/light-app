import { describe, expect, test } from 'bun:test'

import type { WalletTxOutLike } from '@repo/wallet-native'

import { loadWalletNativeHost } from '../../../../../testing/walletNativeHost'
import { WALLET_RPC_ERROR_REASONS } from '../../../../../wallet-rpc/errors'
import type { LiquidWalletAccount } from '../../../application/backends/LiquidWalletBackend'
import { loadHostFixtures } from '../testing/hostFixtures'
import { PsetMaps } from './PsetMaps'
import type { LiquidSentTransactions } from './sentTransactions'
import { blindAndInspectPset, signPset } from './signPset'

async function rejection(pending: Promise<unknown>): Promise<unknown> {
  try {
    await pending
  } catch (error) {
    return error
  }
  throw new Error('Expected the call to fail.')
}

const lwk = await loadWalletNativeHost()
const fixtures = await loadHostFixtures()
const ASSET = fixtures.REGTEST_POLICY_ASSET
const SIGNED_FOR = { action: 'Signed transaction', holding: [], origin: 'https://dapp.example' }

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

function signatureCounts(pset: string) {
  return PsetMaps.parse(pset).inputs.map(input => input.signatures.size)
}

/** The abandon wallet funded offline, its two coins (1 000 and 98 750 sats) and what it hands over. */
function wallet() {
  const funded = fixtures.fundedRegtestWallet()
  const remembered: string[] = []
  const broadcast: string[] = []
  const sentTransactions = {
    async broadcast(_account: unknown, hex: string) {
      broadcast.push(hex)
      return lwk.Transaction.fromString(hex).txid().toString()
    },
    async remember(_account: unknown, hex: string) {
      remembered.push(hex)
    },
  } as unknown as LiquidSentTransactions
  const account = {
    implementation: { lwk, signer: funded.signer, wollet: funded.wollet },
  } as unknown as LiquidWalletAccount
  const coin = (value: bigint) =>
    funded.wollet.utxos().find(utxo => utxo.unblinded().value() === value)!

  return {
    account,
    big: coin(98_750n),
    broadcast,
    deps: { logger: silent, sentTransactions },
    funded,
    remembered,
    small: coin(1_000n),
  }
}

const inputOf = (coin: WalletTxOutLike) => ({
  txid: coin.outpoint().txid().toString(),
  vout: coin.outpoint().vout(),
  witnessUtxo: fixtures.fromHex(
    fixtures.txOutHexes(fixtures.FUNDING_TX_HEX)[coin.outpoint().vout()]!,
  ),
})

/** The receive address 0 of the abandon wallet, the way a dapp writes an output to it. */
const destination = new lwk.SmplxSigner(fixtures.ABANDON, 'regtest')

const confidentialOutput = (amount: bigint) => ({
  amount,
  asset: ASSET,
  blinderIndex: 0,
  blindingPubkey: fixtures.fromHex(destination.blindingPublicKey()),
  scriptPubkey: fixtures.fromHex(destination.scriptPubkeyHex()),
})

const fee = (amount: bigint) => ({ amount, asset: ASSET, scriptPubkey: new Uint8Array() })

describe('reviewing a dapp PSET', () => {
  test('blinds the wallet outputs and shows the fee, the net effect and the spent coin', async () => {
    const { account, big } = wallet()
    const pset = fixtures.encodePsetV2([inputOf(big)], [confidentialOutput(98_000n), fee(750n)])

    const review = await blindAndInspectPset(account, pset)

    expect(review.fees).toEqual([{ amount: '750', asset: ASSET }])
    expect(review.netEffect).toEqual([{ amount: '-750', asset: ASSET }])
    expect(review.inputs).toEqual([
      { amount: '98750', asset: ASSET, index: 0, owned: true, sighashType: 1 },
    ])
    expect(review.issuances).toEqual([])
    // The wallet blinded these outputs itself, so it vouches for their amounts.
    expect(review.outputs.map(output => [output.amount, output.owned])).toEqual([
      ['98000', true],
      ['750', false],
    ])

    const [payment] = (await new lwk.Pset(review.pset).extractTx()).outputs()
    expect(payment!.isPartiallyBlinded()).toBe(true)
    expect(
      payment!
        .unblind(
          fixtures.slip77BlindingKey(fixtures.ABANDON_SLIP77, payment!.scriptPubkey().bytes()),
        )
        .value(),
    ).toBe(98_000n)

    // Sent back already blinded, the same outputs carry amounts nothing proves.
    const again = await blindAndInspectPset(account, review.pset)
    expect(again.outputs.map(output => output.amount)).toEqual([undefined, '750'])
    expect(again.pset).toBe(review.pset)
  })

  test('refuses a foreign input it cannot read', async () => {
    const { account, big } = wallet()
    const maps = PsetMaps.parse(
      fixtures.encodePsetV2(
        [{ ...inputOf(big), txid: '33'.repeat(32) }],
        [confidentialOutput(98_000n), fee(750n)],
      ),
    )
    maps.inputs[0]!.entries.delete('01')

    expect(await rejection(blindAndInspectPset(account, maps.toString()))).toHaveProperty(
      'message',
      expect.stringContaining('Every input needs its witness UTXO before blinding.'),
    )
  })

  test('refuses a foreign confidential input instead of guessing its secrets', async () => {
    const { account, big } = wallet()
    const pset = fixtures.encodePsetV2(
      [{ ...inputOf(big), txid: '44'.repeat(32) }],
      [confidentialOutput(98_000n), fee(750n)],
    )

    expect(await rejection(blindAndInspectPset(account, pset))).toMatchObject({
      data: { reason: WALLET_RPC_ERROR_REASONS.INVALID_PSET_REQUEST },
      message: 'Cannot blind a foreign confidential input without its blinding secrets.',
    })
  })

  test('blinds against a foreign explicit input with secrets read from its prevout', async () => {
    const { account } = wallet()
    const foreign = {
      txid: '55'.repeat(32),
      vout: 0,
      witnessUtxo: fixtures.explicitTxOut(
        ASSET,
        10_000n,
        fixtures.fromHex('0014' + '11'.repeat(20)),
      ),
    }

    const review = await blindAndInspectPset(
      account,
      fixtures.encodePsetV2([foreign], [confidentialOutput(9_000n), fee(1_000n)]),
    )

    expect(review.inputs).toEqual([
      { amount: '10000', asset: ASSET, index: 0, owned: false, sighashType: 1 },
    ])
    expect(review.netEffect).toEqual([{ amount: '9000', asset: ASSET }])
  })
})

describe('signing a reviewed PSET', () => {
  test('signs the listed input and keeps the reviewed transaction', async () => {
    const { account, big, deps, remembered } = wallet()
    const review = await blindAndInspectPset(
      account,
      fixtures.encodePsetV2([inputOf(big)], [confidentialOutput(98_000n), fee(750n)]),
    )

    const signed = await signPset(
      deps,
      account,
      {
        broadcast: false,
        reviewedPset: review.pset,
        signInputs: [{ address: 'wallet', index: 0, sighashTypes: [1] }],
      } as never,
      SIGNED_FOR,
    )

    expect(signed.txid).toBeUndefined()
    expect(signatureCounts(review.pset)).toEqual([0])
    expect(signatureCounts(signed.pset)).toEqual([1])
    expect((await new lwk.Pset(signed.pset).extractTx()).toString()).toBe(
      (await new lwk.Pset(review.pset).extractTx()).toString(),
    )
    expect(remembered).toHaveLength(1)
  })

  test('keeps only the signature on the listed input, whatever else the signer signs', async () => {
    const { account, big, deps, small } = wallet()
    const review = await blindAndInspectPset(
      account,
      fixtures.encodePsetV2(
        [inputOf(small), inputOf(big)],
        [confidentialOutput(99_000n), fee(750n)],
      ),
    )

    const signed = await signPset(
      deps,
      account,
      {
        broadcast: false,
        reviewedPset: review.pset,
        signInputs: [{ address: 'wallet', index: 1, sighashTypes: [1] }],
      } as never,
      SIGNED_FOR,
    )

    expect(signatureCounts(signed.pset)).toEqual([0, 1])
  })

  test('finalizes and broadcasts when asked, and the wallet can spend the result', async () => {
    const { account, big, broadcast, deps, funded } = wallet()
    const review = await blindAndInspectPset(
      account,
      fixtures.encodePsetV2([inputOf(big)], [confidentialOutput(98_000n), fee(750n)]),
    )

    const signed = await signPset(
      deps,
      account,
      {
        broadcast: true,
        reviewedPset: review.pset,
        signInputs: [{ address: 'wallet', index: 0, sighashTypes: [1] }],
      } as never,
      SIGNED_FOR,
    )

    expect(broadcast).toHaveLength(1)
    const tx = lwk.Transaction.fromString(broadcast[0]!)
    expect(signed.txid).toBe(tx.txid().toString())
    funded.wollet.applyTransaction(tx)
    expect(funded.wollet.balance().get(ASSET)).toBe(99_750n - 750n)
  })

  test('refuses a request that lists no input, or an input the transaction lacks', async () => {
    const { account, big, deps } = wallet()
    const review = await blindAndInspectPset(
      account,
      fixtures.encodePsetV2([inputOf(big)], [confidentialOutput(98_000n), fee(750n)]),
    )
    const signing = (signInputs: unknown[]) =>
      signPset(
        deps,
        account,
        { broadcast: false, reviewedPset: review.pset, signInputs } as never,
        SIGNED_FOR,
      )

    expect(await rejection(signing([]))).toMatchObject({
      data: { reason: WALLET_RPC_ERROR_REASONS.INVALID_PSET_REQUEST },
    })
    expect(
      await rejection(signing([{ address: 'wallet', index: 1, sighashTypes: [1] }])),
    ).toHaveProperty(
      'message',
      expect.stringContaining('The dapp asked to sign an input the transaction does not have.'),
    )
  })

  test('refuses an input the wallet holds no key for', async () => {
    const { account, deps } = wallet()
    const foreign = {
      txid: '55'.repeat(32),
      vout: 0,
      witnessUtxo: fixtures.explicitTxOut(
        ASSET,
        10_000n,
        fixtures.fromHex('0014' + '11'.repeat(20)),
      ),
    }
    const review = await blindAndInspectPset(
      account,
      fixtures.encodePsetV2([foreign], [confidentialOutput(9_000n), fee(1_000n)]),
    )

    expect(
      await rejection(
        signPset(
          deps,
          account,
          {
            broadcast: false,
            reviewedPset: review.pset,
            signInputs: [{ address: 'wallet', index: 0, sighashTypes: [1] }],
          } as never,
          SIGNED_FOR,
        ),
      ),
    ).toMatchObject({
      data: { reason: WALLET_RPC_ERROR_REASONS.WALLET_PSET_SIGNING_FAILED },
    })
  })
})
