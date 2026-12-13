import type { TxOutSecretsLike, WolletLike } from '@repo/liquid-native'

import type {
  LiquidBlindingSecrets,
  LiquidUtxoSnapshot,
} from '../../../application/backends/LiquidWalletBackend'
import { walletTxOut } from './walletTxOut'

export function readWalletUtxos(wollet: WolletLike): LiquidUtxoSnapshot[] {
  const transactionHexes = new Map(
    wollet.transactions().map(walletTx => [walletTx.txid().toString(), walletTx.tx().toString()]),
  )

  const snapshots: LiquidUtxoSnapshot[] = []

  for (const utxo of wollet.utxos()) {
    const unblinded = utxo.unblinded()
    const outpoint = utxo.outpoint()
    const txid = outpoint.txid().toString()
    const vout = outpoint.vout()
    const txOut = walletTxOut(transactionHexes.get(txid) ?? '', txid, vout)
    const spendable = utxo.height() !== undefined
    const confidential = txOut.confidential

    const snapshot: LiquidUtxoSnapshot = {
      address: utxo.address().toString(),
      amountSats: unblinded.value().toString(),
      confidential,
      derivationPath: `${utxo.extInt()}/${utxo.wildcardIndex()}`,
      rawAssetId: unblinded.asset(),
      scriptPubKey: utxo.scriptPubkey().toString(),
      spendable,
      txid,
      txOut: txOut.hex,
      vout,
    }

    if (confidential) {
      snapshot.blindingSecrets = secretsOf(unblinded)
    }

    snapshots.push(snapshot)
  }

  return snapshots
}

function secretsOf(unblinded: TxOutSecretsLike): LiquidBlindingSecrets {
  return {
    asset: unblinded.asset(),
    assetBlindingFactor: unblinded.assetBlindingFactor().toString(),
    value: Number(unblinded.value()),
    valueBlindingFactor: unblinded.valueBlindingFactor().toString(),
  }
}
