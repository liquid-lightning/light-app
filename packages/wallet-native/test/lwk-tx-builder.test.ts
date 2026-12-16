// Mirrors the extension's transfer adapter
// (apps/extension/src/core/chains/liquid/adapters/lwk/wallet/sendTransfer/index.ts):
// build with TxBuilder, read the fee off the PSET, sign, finalize and extract.

import { describe, expect, test } from 'bun:test'

import {
  REGTEST_POLICY_ASSET,
  foreignAddress,
  fundedRegtestWallet,
  type FundedWallet,
} from './fixtures'
import { Address, LwkError, TxBuilder, type AddressLike, type PsetLike } from './generated'

const MAINNET_ADDRESS =
  'lq1qqduq2l8maf4580wle4hevmk62xqqw3quckshkt2rex3ylw83824y4g96xl0uugdz4qks5v7w4pdpvztyy5kw7r7e56jcwm0p0'

/** An asset the funded wallet does not hold. */
const OTHER_ASSET = '0000460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470'

/** The adapter's feeOf: the explicit amount of the outputs with an empty script. */
const feeOf = (pset: PsetLike) =>
  pset
    .outputs()
    .filter(output => output.scriptPubkey().bytes().length === 0)
    .reduce((total, output) => total + (output.amount() ?? 0n), 0n)

type Transfer = {
  amount: bigint
  asset?: string
  feeRate?: number
  recipient: AddressLike
  sendAll?: boolean
}

/** The adapter's buildTransfer on the funded regtest wallet. */
async function buildTransfer(wallet: FundedWallet, transfer: Transfer) {
  const asset = transfer.asset ?? REGTEST_POLICY_ASSET
  let builder = new TxBuilder(wallet.network)
  if (transfer.feeRate !== undefined) builder = builder.feeRate(transfer.feeRate)
  if (transfer.sendAll) {
    const draining = builder.drainLbtcWallet()
    builder = transfer.recipient.isBlinded()
      ? draining.drainLbtcTo(transfer.recipient)
      : draining.drainLbtcToExplicit(transfer.recipient)
  } else if (!transfer.recipient.isBlinded()) {
    builder = builder.addExplicitRecipient(transfer.recipient, transfer.amount, asset)
  } else if (asset === wallet.network.policyAsset()) {
    builder = builder.addLbtcRecipient(transfer.recipient, transfer.amount)
  } else {
    builder = builder.addRecipient(transfer.recipient, transfer.amount, asset)
  }
  return builder.finish(wallet.wollet)
}

const rejection = async (pending: Promise<unknown>): Promise<unknown> => {
  try {
    await pending
  } catch (error) {
    return error
  }
  throw new Error('expected the call to fail')
}

describe('wallet/sendTransfer/index.ts', () => {
  test('quotes a confidential L-BTC transfer: the PSET pays the recipient and an explicit fee', async () => {
    const wallet = fundedRegtestWallet()
    const recipient = foreignAddress(wallet.network)
    const pset = await buildTransfer(wallet, { amount: 1000n, feeRate: 100, recipient })
    const fee = feeOf(pset)
    const details = await wallet.wollet.psetDetails(pset)

    expect(fee).toBeGreaterThan(0n)
    expect(details.balance().fees()).toEqual(new Map([[REGTEST_POLICY_ASSET, fee]]))
    expect(details.balance().balances()).toEqual(new Map([[REGTEST_POLICY_ASSET, -(1000n + fee)]]))
    const [paid] = details.balance().recipients()
    expect(paid!.value()).toBe(1000n)
    expect(paid!.address()?.toString()).toBe(recipient.toString())
  })

  test('a higher fee rate quotes a higher fee, and no rate falls back to the default', async () => {
    const wallet = fundedRegtestWallet()
    const recipient = foreignAddress(wallet.network)
    const low = feeOf(await buildTransfer(wallet, { amount: 1000n, feeRate: 100, recipient }))
    const high = feeOf(await buildTransfer(wallet, { amount: 1000n, feeRate: 1000, recipient }))
    const fallback = feeOf(await buildTransfer(wallet, { amount: 1000n, recipient }))

    expect(high).toBeGreaterThan(low * 9n)
    // LWK's default rate is 100 sat/kvB.
    expect(fallback).toBe(low)
    expect(() => new TxBuilder(wallet.network).feeRate(-1)).toThrow()
  })

  test('sends the whole L-BTC balance minus the fee when sending all', async () => {
    const wallet = fundedRegtestWallet()
    const recipient = foreignAddress(wallet.network)
    const pset = await buildTransfer(wallet, { amount: 0n, recipient, sendAll: true })
    const fee = feeOf(pset)
    const balance = wallet.wollet.balance().get(REGTEST_POLICY_ASSET)!

    // estimateMaxSend: the quoted amount is the balance minus the fee.
    const [paid] = (await wallet.wollet.psetDetails(pset)).balance().recipients()
    expect(pset.inputs()).toHaveLength(wallet.wollet.utxos().length)
    expect(paid!.value()).toBe(balance - fee)
    expect(paid!.address()?.toString()).toBe(recipient.toString())
  })

  test('pays an unconfidential recipient an explicit output', async () => {
    const wallet = fundedRegtestWallet()
    const recipient = foreignAddress(wallet.network).toUnconfidential()
    const pset = await buildTransfer(wallet, { amount: 1500n, recipient })
    const tx = await (await wallet.wollet.finalize(await wallet.signer.sign(pset))).extractTx()
    const paid = tx
      .outputs()
      .find(output => output.scriptPubkey().toString() === recipient.scriptPubkey().toString())

    expect(paid?.isPartiallyBlinded()).toBe(false)
    expect(paid?.value()).toBe(1500n)
    expect(paid?.asset()).toBe(REGTEST_POLICY_ASSET)
  })

  test('refuses to drain confidential coins into explicit outputs only', async () => {
    const wallet = fundedRegtestWallet()
    const recipient = foreignAddress(wallet.network).toUnconfidential()
    const error = await rejection(buildTransfer(wallet, { amount: 0n, recipient, sendAll: true }))

    // Nothing would balance the blinded inputs' commitments.
    expect(LwkError.Generic.instanceOf(error) && error.inner.msg).toBe('MissingBlindedOutput')
  })

  test('signs, finalizes and extracts a transfer the wallet then holds as pending', async () => {
    const wallet = fundedRegtestWallet()
    const pset = await buildTransfer(wallet, {
      amount: 4000n,
      feeRate: 100,
      recipient: foreignAddress(wallet.network),
    })
    const fee = feeOf(pset)

    const signed = await wallet.signer.sign(pset)
    expect(signed.toString()).not.toBe(pset.toString())
    const tx = await (await wallet.wollet.finalize(signed)).extractTx()
    wallet.wollet.applyTransaction(tx)

    expect(wallet.wollet.balance().get(REGTEST_POLICY_ASSET)).toBe(99_750n - 4000n - fee)
    const [pending] = wallet.wollet.transactions()
    expect(pending!.txid().toString()).toBe(tx.txid().toString())
    expect(pending!.fee()).toBe(fee)
    expect(pending!.type()).toBe('outgoing')
  })

  // sendTransfer tells a shortfall apart from other build failures; the error
  // variant carries what is missing, so no error text is matched.
  test('reports a shortfall as InsufficientFunds with the missing asset and amount', async () => {
    const wallet = fundedRegtestWallet()
    const recipient = foreignAddress(wallet.network)

    const lbtc = await rejection(buildTransfer(wallet, { amount: 99_750n, recipient }))
    expect(LwkError.InsufficientFunds.instanceOf(lbtc)).toBe(true)
    if (!LwkError.InsufficientFunds.instanceOf(lbtc)) return
    expect(lbtc.inner.assetId).toBe(REGTEST_POLICY_ASSET)
    expect(lbtc.inner.missingSats).toBeGreaterThan(0n)

    const asset = await rejection(
      buildTransfer(wallet, { amount: 1n, asset: OTHER_ASSET, recipient }),
    )
    expect(LwkError.InsufficientFunds.instanceOf(asset)).toBe(true)
    if (!LwkError.InsufficientFunds.instanceOf(asset)) return
    expect(asset.inner).toEqual({ assetId: OTHER_ASSET, missingSats: 1n })
  })

  test('refuses a recipient of another network', () => {
    const wallet = fundedRegtestWallet()
    const mainnet = new Address(MAINNET_ADDRESS)

    // validateRecipientNetwork compares Address.isMainnet with the chain.
    expect(mainnet.isMainnet()).toBe(true)
    expect(wallet.network.isMainnet()).toBe(false)
    expect(() => new TxBuilder(wallet.network).addLbtcRecipient(mainnet, 1000n)).toThrow()
  })

  test('a builder step consumes the previous builder', () => {
    const wallet = fundedRegtestWallet()
    const first = new TxBuilder(wallet.network)
    first.feeRate(100)

    let error: unknown
    try {
      first.drainLbtcWallet()
    } catch (caught) {
      error = caught
    }
    expect(LwkError.ObjectConsumed.instanceOf(error)).toBe(true)
  })
})
