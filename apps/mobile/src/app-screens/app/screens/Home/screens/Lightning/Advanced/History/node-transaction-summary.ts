import type { LightningNodeTransaction, LightningUtxo } from '@repo/wallet-core'

/** One amount of a transaction's summary; `transfer`: moved between the node's own wallets. */
export type NodeTransactionLine = { rawAssetId: string; msat: bigint; transfer: boolean }

/** An input or output of the Lightning wallet the node tracks, with the output it is. */
export type TrackedIo = { index: number; utxo: LightningUtxo }

export type NodeTransactionSummary = {
  lines: NodeTransactionLine[]
  /** The node's fee: the Lightning wallet's when it funded the transaction, plus the asset wallet's. */
  fee: bigint
  inputs: TrackedIo[]
  outputs: TrackedIo[]
}

const outpointOf = (txid: string, index: number) => `${txid}:${index}`

const sum = (values: bigint[]) => values.reduce((total, value) => total + value, 0n)

/** The Lightning wallet's outputs (spent ones too), by outpoint, to match transactions against. */
export function trackLightningOutputs(utxos: LightningUtxo[]) {
  return new Map(
    utxos
      .filter(utxo => utxo.wallet === 'lightning')
      .map(utxo => [outpointOf(utxo.txid, utxo.vout), utxo]),
  )
}

/**
 * What a node transaction did, by light-app's rules (`TransactionsTab.kt:200-260`):
 * the issued assets the asset wallet moved, plus the Lightning wallet's net L-BTC;
 * a move from the Lightning wallet to the asset wallet (a fee top-up) and a
 * transaction that only regrouped the node's own outputs read as transfers.
 */
export function summarizeNodeTransaction(
  transaction: LightningNodeTransaction,
  tracked: Map<string, LightningUtxo>,
  nativeAssetId: string,
): NodeTransactionSummary {
  const { lightning, assets } = transaction

  const inputs = (lightning?.inputs ?? []).flatMap(({ txid, index }) => {
    const utxo = tracked.get(outpointOf(txid, index))

    return utxo ? [{ index, utxo }] : []
  })
  const outputs = (lightning?.outputs ?? []).flatMap(({ index }) => {
    const utxo = tracked.get(outpointOf(transaction.txid, index))

    return utxo ? [{ index, utxo }] : []
  })

  // The fee output counts as the node's only when the node funded the transaction.
  const lightningFee = inputs.length
    ? sum((lightning?.outputs ?? []).filter(output => output.isFee).map(o => BigInt(o.amount)))
    : 0n
  const lightningNet =
    sum(outputs.map(({ utxo }) => BigInt(utxo.amount))) -
    sum(inputs.map(({ utxo }) => BigInt(utxo.amount))) +
    lightningFee
  const fee = lightningFee + BigInt(assets?.fee ?? '0')

  const assetAmounts = assets?.amounts ?? []
  const assetWalletNative = sum(
    assetAmounts.filter(a => a.rawAssetId === nativeAssetId).map(a => BigInt(a.amount)),
  )
  const assetLines = assetAmounts
    .filter(a => a.rawAssetId !== nativeAssetId && BigInt(a.amount) !== 0n)
    .map(a => ({ rawAssetId: a.rawAssetId, msat: BigInt(a.amount), transfer: false }))

  const isFeeTopUp = lightning !== null && lightningNet < 0n && assetWalletNative === -lightningNet

  const lines = (() => {
    if (isFeeTopUp) {
      return [...assetLines, { rawAssetId: nativeAssetId, msat: assetWalletNative, transfer: true }]
    }
    if (lightning !== null && (lightningNet !== 0n || !assetLines.length)) {
      return [...assetLines, { rawAssetId: nativeAssetId, msat: lightningNet, transfer: false }]
    }
    if (assetLines.length) return assetLines

    return [{ rawAssetId: nativeAssetId, msat: assetWalletNative, transfer: false }]
  })()

  if (lines.some(line => line.msat !== 0n)) return { lines, fee, inputs, outputs }

  // Nothing net, the fee aside: the node regrouped its own outputs. Show what moved.
  const lightningMoved = inputs.length ? sum(outputs.map(({ utxo }) => BigInt(utxo.amount))) : 0n
  const moved = new Map<string, bigint>()

  for (const output of assets?.outputs ?? []) {
    const amount = BigInt(output.amount)

    if (amount > 0n) moved.set(output.rawAssetId, (moved.get(output.rawAssetId) ?? 0n) + amount)
  }
  moved.set(nativeAssetId, (moved.get(nativeAssetId) ?? 0n) + lightningMoved)

  const movedLines = [...moved]
    .filter(([, msat]) => msat !== 0n)
    .map(([rawAssetId, msat]) => ({ rawAssetId, msat, transfer: true }))

  return { lines: movedLines.length ? movedLines : lines, fee, inputs, outputs }
}
