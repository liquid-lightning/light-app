// Mirrors the extension's wallet-state readers (addresses, tip, UTXOs, balances,
// activity), its unblinder and its sent-transaction bookkeeping
// (apps/extension/src/core/chains/liquid/adapters/lwk/{wallet,sync-worker}/**),
// on the abandon wallet funded offline on regtest.

import { describe, expect, test } from 'bun:test'

import {
  ABANDON,
  ABANDON_SLIP77,
  FUNDING_HEIGHT,
  FUNDING_TIME,
  FUNDING_TX_HEX,
  REGTEST_POLICY_ASSET,
  blindingKeyOf,
  craftUpdate,
  foreignAddress,
  fundedRegtestWallet,
  slip77BlindingKey,
  txOutHexes,
} from './fixtures'
import {
  Address,
  Chain,
  LwkError,
  Mnemonic,
  Network,
  Signer,
  SmplxSigner,
  SmplxTransactionBuilder,
  Transaction,
  TxBuilder,
  Update,
  Wollet,
  WolletDescriptor,
  smplxEstimateStrictFee,
  type WalletTxOutLike,
  type WolletLike,
} from './generated'

const FUNDING_TXID = 'be88856513c6c0d2fb50cb905e229b3b89b93cddda40884b2dc73a26a1e80c2b'

/** The extension's walletTxOut: the raw output and whether it is confidential. */
const walletTxOut = (transactionHex: string, vout: number) => {
  const txOut = txOutHexes(transactionHex)[vout]!
  return { confidential: !txOut.startsWith('01'), hex: txOut }
}

/** Pays `satoshi` L-BTC from the wallet to its own unconfidential receive address 6. */
async function payExplicitlyToSelf(satoshi: bigint) {
  const wallet = fundedRegtestWallet()
  const explicit = wallet.wollet.address(6).address().toUnconfidential()
  const pset = await new TxBuilder(wallet.network)
    .addExplicitRecipient(explicit, satoshi, wallet.network.policyAsset())
    .finish(wallet.wollet)
  const tx = await (await wallet.wollet.finalize(await wallet.signer.sign(pset))).extractTx()
  wallet.wollet.applyTransaction(tx)
  return { ...wallet, tx }
}

/** The extension's readWalletUtxos snapshot of each confidential UTXO. */
function readWalletUtxos(wollet: WolletLike) {
  const transactionHexes = new Map(
    wollet.transactions().map(walletTx => [walletTx.txid().toString(), walletTx.tx().toString()]),
  )
  return wollet.utxos().map(utxo => {
    const unblinded = utxo.unblinded()
    const txid = utxo.outpoint().txid().toString()
    const vout = utxo.outpoint().vout()
    const txOut = walletTxOut(transactionHexes.get(txid)!, vout)
    return {
      address: utxo.address().toString(),
      amountSats: unblinded.value(),
      blindingSecrets: {
        asset: unblinded.asset(),
        assetBlindingFactor: unblinded.assetBlindingFactor().toString(),
        valueBlindingFactor: unblinded.valueBlindingFactor().toString(),
      },
      confidential: txOut.confidential,
      derivationPath: `${utxo.extInt()}/${utxo.wildcardIndex()}`,
      rawAssetId: unblinded.asset(),
      scriptPubKey: utxo.scriptPubkey().toString(),
      spendable: utxo.height() !== undefined,
      txOut: txOut.hex,
      txid,
      vout,
    }
  })
}

/** The extension's readExplicitWalletUtxos: owned explicit outputs no wallet input spends. */
function readExplicitWalletUtxos(wollet: WolletLike) {
  const spent = new Set<string>()
  const candidates = new Map<
    string,
    {
      address: string
      amountSats: bigint
      derivationPath: string
      spendable: boolean
      txOut: string
    }
  >()
  for (const walletTx of wollet.transactions()) {
    for (const previous of walletTx.inputs()) {
      if (previous) spent.add(previous.outpoint().toString())
    }
    const transactionHex = walletTx.tx().toString()
    for (const owned of walletTx.outputs()) {
      if (!owned) continue
      const txOut = walletTxOut(transactionHex, owned.outpoint().vout())
      if (txOut.confidential) continue
      const chain = owned.extInt()
      const index = owned.wildcardIndex()
      candidates.set(owned.outpoint().toString(), {
        address:
          chain === Chain.External
            ? wollet.address(index).address().toString()
            : owned.address().toString(),
        amountSats: owned.unblinded().value(),
        derivationPath: `${chain}/${index}`,
        spendable: owned.height() !== undefined,
        txOut: txOut.hex,
      })
    }
  }
  return [...candidates].filter(([key]) => !spent.has(key)).map(([, utxo]) => utxo)
}

/** The extension's readWalletActivity: net change per asset, explicit outputs included. */
function readWalletActivity(wollet: WolletLike) {
  const explicit = (txOut: WalletTxOutLike | undefined) => {
    const secrets = txOut?.unblinded()
    return secrets?.isExplicit() ? secrets : undefined
  }
  return wollet
    .transactions()
    .map(walletTx => {
      const nets = new Map(walletTx.balance())
      const add = (asset: string, amount: bigint) =>
        nets.set(asset, (nets.get(asset) ?? 0n) + amount)
      for (const output of walletTx.outputs()) {
        const secrets = explicit(output)
        if (secrets) add(secrets.asset(), secrets.value())
      }
      for (const input of walletTx.inputs()) {
        const secrets = explicit(input)
        if (secrets) add(secrets.asset(), -secrets.value())
      }
      return {
        changes: [...nets].filter(([, amount]) => amount !== 0n),
        feeSats: walletTx.fee(),
        timestamp: walletTx.timestamp() ?? null,
        txid: walletTx.txid().toString(),
      }
    })
    .toSorted(
      (a, b) =>
        (b.timestamp ?? Number.POSITIVE_INFINITY) - (a.timestamp ?? Number.POSITIVE_INFINITY),
    )
}

describe('wallet/getReceiveAddress.ts', () => {
  test('offers the first unused receive address, which moves past used ones', () => {
    const network = Network.testnet()
    const fresh = new Wollet(
      network,
      new Signer(new Mnemonic(ABANDON), network).wpkhSlip77Descriptor(0),
    )
    expect(fresh.address(undefined).index()).toBe(0)

    // Funding paid receive address 1 and change address 0.
    const { wollet } = fundedRegtestWallet()
    expect(wollet.address(undefined).index()).toBe(2)
    expect(wollet.change(undefined).index()).toBe(1)
  })

  test('the signing address pairs the confidential address with its explicit form', () => {
    const network = Network.testnet()
    const wollet = new Wollet(
      network,
      new Signer(new Mnemonic(ABANDON), network).wpkhSlip77Descriptor(0),
    )
    const signing = wollet.address(0)

    expect(signing.index()).toBe(0)
    expect(signing.address().toUnconfidential().toString()).toBe(
      'tex1q6rz28mcfaxtmd6v789l9rrlrusdprr9p634wu8',
    )
    expect(signing.address().toUnconfidential().isBlinded()).toBe(false)
  })
})

describe('wallet/readAddress.ts', () => {
  const network = Network.testnet()
  const wollet = new Wollet(
    network,
    new Signer(new Mnemonic(ABANDON), network).wpkhSlip77Descriptor(0),
  )

  /** The adapter's addressReader. */
  const readAddress = (text: string) => {
    const address = new Address(text)
    if (address.isMainnet() !== network.isMainnet())
      throw new Error(`${text} is an address of another network.`)
    const scriptPubKeyHex = address.scriptPubkey().toString()
    return address.isBlinded()
      ? { blindingPublicKeyHex: blindingKeyOf(text), scriptPubKeyHex }
      : { scriptPubKeyHex }
  }

  test('reads the script and blinding key of a confidential address', () => {
    const address = wollet.address(0).address().toString()

    expect(readAddress(address)).toEqual({
      // The SLIP77 key of receive address 0, which the Simplex signer also blinds to.
      blindingPublicKeyHex: new SmplxSigner(ABANDON, 'liquidtestnet').blindingPublicKey(),
      scriptPubKeyHex: '0014d0c4a3ef09e997b6e99e397e518fe3e41a118ca1',
    })
    expect(readAddress('tex1q6rz28mcfaxtmd6v789l9rrlrusdprr9p634wu8')).toEqual({
      scriptPubKeyHex: '0014d0c4a3ef09e997b6e99e397e518fe3e41a118ca1',
    })
  })

  test('refuses an address of another network', () => {
    expect(() =>
      readAddress(
        'lq1qqduq2l8maf4580wle4hevmk62xqqw3quckshkt2rex3ylw83824y4g96xl0uugdz4qks5v7w4pdpvztyy5kw7r7e56jcwm0p0',
      ),
    ).toThrow('another network')
    expect(() => new Address('not an address')).toThrow()
  })
})

describe('wallet/readChainTipHeight.ts', () => {
  test('reads the tip of the last applied scan', () => {
    const network = Network.regtestDefault()
    const fresh = new Wollet(
      network,
      new Signer(new Mnemonic(ABANDON), network).wpkhSlip77Descriptor(0),
    )
    expect(fresh.tip().height()).toBe(0)

    const tip = fundedRegtestWallet().wollet.tip()
    expect(tip.height()).toBe(FUNDING_HEIGHT + 1)
    expect(tip.hash()).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('wallet/readWalletUtxos.ts and wallet/WalletCoins.ts', () => {
  test('snapshots each confidential UTXO with its raw output, path and blinding secrets', () => {
    const { wollet } = fundedRegtestWallet()
    const utxos = readWalletUtxos(wollet).toSorted((a, b) => a.vout - b.vout)
    const [receive, change] = utxos

    expect(utxos).toHaveLength(2)
    expect(receive).toMatchObject({
      amountSats: 1000n,
      confidential: true,
      derivationPath: '0/1',
      rawAssetId: REGTEST_POLICY_ASSET,
      spendable: true,
      txOut: txOutHexes(FUNDING_TX_HEX)[0],
      txid: FUNDING_TXID,
      vout: 0,
    })
    expect(receive!.address).toBe(wollet.address(1).address().toString())
    expect(change).toMatchObject({ amountSats: 98750n, derivationPath: '1/0', vout: 1 })
    expect(change!.scriptPubKey).toBe(wollet.change(0).address().scriptPubkey().toString())
    expect(change!.blindingSecrets.assetBlindingFactor).toMatch(/^[0-9a-f]{64}$/)
    expect(change!.blindingSecrets.assetBlindingFactor).not.toBe('0'.repeat(64))
  })

  test('the snapshot secrets are the ones the funding output opens to', () => {
    const { wollet } = fundedRegtestWallet()
    const coin = readWalletUtxos(wollet).find(utxo => utxo.vout === 1)!
    const output = Transaction.fromString(FUNDING_TX_HEX).outputs()[1]!
    const opened = output.unblind(slip77BlindingKey(ABANDON_SLIP77, output.scriptPubkey().bytes()))

    expect(opened.assetBlindingFactor().toString()).toBe(coin.blindingSecrets.assetBlindingFactor)
    expect(opened.valueBlindingFactor().toString()).toBe(coin.blindingSecrets.valueBlindingFactor)
    expect(opened.value()).toBe(coin.amountSats)
  })
})

describe('wallet/readExplicitWalletUtxos.ts', () => {
  test('finds owned explicit outputs, which LWK lists among transaction outputs but not UTXOs', async () => {
    const { tx, wollet } = await payExplicitlyToSelf(2000n)
    const explicit = readExplicitWalletUtxos(wollet)

    expect(wollet.utxos().some(utxo => utxo.unblinded().isExplicit())).toBe(false)
    expect(explicit).toEqual([
      {
        address: wollet.address(6).address().toString(),
        amountSats: 2000n,
        derivationPath: '0/6',
        // Applied, not yet confirmed by a scan.
        spendable: false,
        txOut: walletTxOut(tx.toString(), 0).hex,
      },
    ])
  })

  test('drops an explicit output once a wallet transaction spends it', async () => {
    const wallet = await payExplicitlyToSelf(2000n)
    const destination = foreignAddress(wallet.network).toUnconfidential().scriptPubkey().toString()
    const coin = wallet.wollet
      .transactions()[0]!
      .outputs()
      .find(output => output?.unblinded().isExplicit())!
    const vout = coin.outpoint().vout()
    // LWK's coin selection skips explicit coins, so the Simplex builder spends it.
    const spend = (amount: bigint) => {
      const builder = new SmplxTransactionBuilder()
      builder.addInput(
        wallet.tx.txid().toString(),
        vout,
        walletTxOut(wallet.tx.toString(), vout).hex,
        undefined,
        '0/6',
      )
      builder.addOutput(destination, amount, REGTEST_POLICY_ASSET)
      return builder
    }
    const fee = await smplxEstimateStrictFee(spend(2000n), 'regtest', 100)
    const signed = await new SmplxSigner(ABANDON, 'regtest').finalizeStrictFee(
      spend(2000n - fee),
      100,
    )
    wallet.wollet.applyTransaction(Transaction.fromString(signed.hex))

    expect(readExplicitWalletUtxos(wallet.wollet)).toEqual([])
  })
})

describe('wallet/readOwnedWalletUtxos.ts, wallet/getBalance.ts and wallet/getUTXOs/index.ts', () => {
  test('the per-asset sum of owned coins includes explicit outputs the LWK balance leaves out', async () => {
    const { wollet } = await payExplicitlyToSelf(2000n)
    const owned = [...readWalletUtxos(wollet), ...readExplicitWalletUtxos(wollet)]
    const sum = owned.reduce((total, utxo) => total + utxo.amountSats, 0n)
    const fee = wollet.transactions()[0]!.fee()

    expect(wollet.balance().get(REGTEST_POLICY_ASSET)).toBe(99_750n - 2000n - fee)
    expect(sum).toBe(99_750n - fee)
  })
})

describe('wallet/readWalletData.ts and wallet/getActivity.ts', () => {
  test('lists activity newest first with net changes that count explicit outputs', async () => {
    const { tx, wollet } = await payExplicitlyToSelf(2000n)
    const [pending, funding] = readWalletActivity(wollet)
    const fee = wollet.transactions()[0]!.fee()

    expect(pending).toEqual({
      // Paying yourself explicitly only costs the fee.
      changes: [[REGTEST_POLICY_ASSET, -fee]],
      feeSats: fee,
      timestamp: null,
      txid: tx.txid().toString(),
    })
    expect(funding).toEqual({
      changes: [[REGTEST_POLICY_ASSET, 99_750n]],
      feeSats: 250n,
      timestamp: FUNDING_TIME,
      txid: FUNDING_TXID,
    })
    expect(wollet.transactions().map(walletTx => walletTx.type())).toEqual(['outgoing', 'incoming'])
  })
})

describe('wallet/walletUnblinder.ts', () => {
  /** The adapter's unblinder for one wallet script. */
  const unblinder = (scriptPubKeyHex: string) => (transactionHex: string, vout: number) => {
    const output = Transaction.fromString(transactionHex).outputs()[vout]
    if (!output?.isPartiallyBlinded()) return undefined
    try {
      const secrets = output.unblind(
        slip77BlindingKey(ABANDON_SLIP77, Buffer.from(scriptPubKeyHex, 'hex')),
      )
      return { asset: secrets.asset(), sats: secrets.value() }
    } catch {
      return undefined
    }
  }

  test('opens wallet outputs with the SLIP77 key of their script', () => {
    const outputs = Transaction.fromString(FUNDING_TX_HEX).outputs()
    const receive = outputs[0]!.scriptPubkey().toString()

    expect(unblinder(receive)(FUNDING_TX_HEX, 0)).toEqual({
      asset: REGTEST_POLICY_ASSET,
      sats: 1000n,
    })
    // The fee output is explicit, and another script's key does not open the output.
    expect(unblinder(receive)(FUNDING_TX_HEX, 2)).toBeUndefined()
    expect(unblinder(outputs[1]!.scriptPubkey().toString())(FUNDING_TX_HEX, 0)).toBeUndefined()
  })

  test('a wrong blinding key fails as an LwkError', () => {
    const output = Transaction.fromString(FUNDING_TX_HEX).outputs()[0]!
    let error: unknown
    try {
      output.unblind(slip77BlindingKey(ABANDON_SLIP77, new Uint8Array(22)))
    } catch (caught) {
      error = caught
    }
    expect(LwkError.Generic.instanceOf(error)).toBe(true)
  })
})

describe('wallet/sentTransactions.ts', () => {
  test('applies a sent transaction until a scan confirms it', async () => {
    const wallet = fundedRegtestWallet()
    const pset = await new TxBuilder(wallet.network)
      .addLbtcRecipient(foreignAddress(wallet.network), 5000n)
      .finish(wallet.wollet)
    const hex = (
      await (await wallet.wollet.finalize(await wallet.signer.sign(pset))).extractTx()
    ).toString()

    // remember(): the txid comes from the raw transaction.
    const sent = Transaction.fromString(hex)
    const txid = sent.txid().toString()

    // applyTo(): only transactions the scan has not returned yet are applied.
    const scanned = new Set(
      wallet.wollet.transactions().map(walletTx => walletTx.txid().toString()),
    )
    expect(scanned.has(txid)).toBe(false)
    wallet.wollet.applyTransaction(sent)
    const [pending] = wallet.wollet.transactions()
    expect(pending!.txid().toString()).toBe(txid)
    expect(pending!.height()).toBeUndefined()
    expect(wallet.wollet.balance().get(REGTEST_POLICY_ASSET)).toBe(99_750n - 5000n - pending!.fee())

    // A later scan returns it confirmed.
    wallet.wollet.applyUpdate(
      craftUpdate(wallet.wollet, ABANDON_SLIP77, [
        { height: FUNDING_HEIGHT, timestamp: FUNDING_TIME, tx: wallet.funding },
        { height: FUNDING_HEIGHT + 1, timestamp: FUNDING_TIME + 60, tx: sent },
      ]),
    )
    const confirmed = wallet.wollet.transactions()
    expect(confirmed.map(walletTx => walletTx.txid().toString())).toEqual([txid, FUNDING_TXID])
    expect(confirmed[0]!.height()).toBe(FUNDING_HEIGHT + 1)
  })
})

describe('wallet/syncAccount.ts and sync-worker/liquidScanCore.ts', () => {
  test('applies scan bytes handed over from the scan worker to the account wallet', () => {
    const scanner = fundedRegtestWallet()
    // scanFresh(): the worker scans its own wollet and posts the serialized update.
    const bytes = craftUpdate(scanner.wollet, ABANDON_SLIP77, [
      { height: FUNDING_HEIGHT, timestamp: FUNDING_TIME, tx: scanner.funding },
    ]).serialize()

    // The account wallet is rebuilt from the stored descriptor string.
    const account = new Wollet(
      Network.regtestDefault(),
      new WolletDescriptor(scanner.descriptor.toString()),
    )
    account.applyUpdate(new Update(bytes))

    expect(account.balance()).toEqual(new Map([[REGTEST_POLICY_ASSET, 99_750n]]))
    expect(account.tip().height()).toBe(FUNDING_HEIGHT + 1)
    expect(readWalletUtxos(account)).toEqual(readWalletUtxos(scanner.wollet))
  })

  test('refuses bytes that are not an update', () => {
    let error: unknown
    try {
      new Update(new Uint8Array([1, 2, 3]))
    } catch (caught) {
      error = caught
    }
    expect(LwkError.Generic.instanceOf(error)).toBe(true)
  })
})
