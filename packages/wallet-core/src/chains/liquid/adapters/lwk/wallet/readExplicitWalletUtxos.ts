import type { Chain, WolletLike } from '@repo/wallet-native'

import type { LiquidUtxoSnapshot } from '../../../application/backends/LiquidWalletBackend'
import { walletTxOut } from './walletTxOut'

// `Chain.External`; the enum is read as a type only, its module value needs React Native.
const CHAIN_EXTERNAL = 0 as Chain

export function readExplicitWalletUtxos(wollet: WolletLike): LiquidUtxoSnapshot[] {
  const spent = new Set<string>()
  const candidates = new Map<string, LiquidUtxoSnapshot>()

  for (const walletTx of wollet.transactions()) {
    for (const input of walletTx.inputs()) {
      if (!input) {
        continue
      }

      const outpoint = input.outpoint()

      spent.add(outpointKey(outpoint.txid().toString(), outpoint.vout()))
    }

    const txid = walletTx.txid().toString()
    const transactionHex = walletTx.tx().toString()

    for (const owned of walletTx.outputs()) {
      if (!owned) {
        continue
      }

      const outpoint = owned.outpoint()
      const vout = outpoint.vout()
      const txOut = walletTxOut(transactionHex, txid, vout)

      if (txOut.confidential) {
        continue
      }

      const chain = owned.extInt()
      const index = owned.wildcardIndex()
      const unblinded = owned.unblinded()

      candidates.set(outpointKey(txid, vout), {
        address:
          chain === CHAIN_EXTERNAL
            ? wollet.address(index).address().toString()
            : owned.address().toString(),
        amountSats: unblinded.value().toString(),
        confidential: false,
        derivationPath: `${chain}/${index}`,
        rawAssetId: unblinded.asset(),
        scriptPubKey: owned.scriptPubkey().toString(),
        spendable: owned.height() !== undefined,
        txid,
        txOut: txOut.hex,
        vout,
      } satisfies LiquidUtxoSnapshot)
    }
  }

  return [...candidates].filter(([key]) => !spent.has(key)).map(([, utxo]) => utxo)
}

function outpointKey(txid: string, vout: number): string {
  return `${txid}:${vout}`
}
