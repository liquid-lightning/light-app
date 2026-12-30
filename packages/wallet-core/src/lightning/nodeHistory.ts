import type { AssetId } from '../wallet/types'
import type { LightningAssetIds } from './chainAdapter'
import type {
  LightningNodeActivity,
  LightningNodeHistoryEntry,
  LightningNodeTransaction,
  LightningUtxo,
  NodeTransactionLine,
  OldWalletMove,
  ProviderAssetTransaction,
  ProviderNodeTransaction,
  ProviderUtxo,
  TrackedIo,
} from './contract'

const outpointOf = (txid: string, index: number) => `${txid}:${index}`

const sum = (values: bigint[]) => values.reduce((total, value) => total + value, 0n)

/** The node's transactions, both sides merged by txid, unconfirmed then newest block first. */
function mergeNodeTransactions(
  ids: LightningAssetIds,
  lightning: readonly ProviderNodeTransaction[],
  assets: readonly ProviderAssetTransaction[],
): LightningNodeTransaction[] {
  const byTxid = new Map<string, LightningNodeTransaction>()

  for (const { blockHeight, inputs, outputs, txid } of lightning) {
    byTxid.set(txid, {
      assets: null,
      blockHeight,
      lightning: { inputs, outputs },
      time: null,
      txid,
    })
  }

  for (const { amounts, blockHeight, fee, outputs, time, txid } of assets) {
    const known = byTxid.get(txid)

    byTxid.set(txid, {
      assets: {
        amounts: amounts.map(({ amount, providerAssetId }) => ({
          amount,
          assetId: ids.toWallet(providerAssetId),
        })),
        fee,
        outputs: outputs.map(({ address, amount, providerAssetId }) => ({
          address,
          amount,
          assetId: ids.toWallet(providerAssetId),
        })),
      },
      blockHeight: known?.blockHeight ?? blockHeight,
      lightning: known?.lightning ?? null,
      time,
      txid,
    })
  }

  const heightOf = (transaction: LightningNodeTransaction) =>
    transaction.blockHeight ?? Number.POSITIVE_INFINITY

  return [...byTxid.values()].sort((a, b) => heightOf(b) - heightOf(a))
}

/**
 * The node's transactions, both sides merged by txid, unconfirmed then newest block first, and
 * its native outputs (spent ones too) by outpoint, which tell its own inputs and outputs.
 */
export type NodeHistory = {
  transactions: LightningNodeTransaction[]
  tracked: ReadonlyMap<string, LightningUtxo>
}

/** The node's own native inputs and outputs of `transaction`. */
function trackedIoOf(
  { lightning, txid }: LightningNodeTransaction,
  tracked: NodeHistory['tracked'],
): { inputs: TrackedIo[]; outputs: TrackedIo[] } {
  return {
    inputs: (lightning?.inputs ?? []).flatMap(({ txid: spent, index }) => {
      const utxo = tracked.get(outpointOf(spent, index))

      return utxo ? [{ index, utxo }] : []
    }),
    outputs: (lightning?.outputs ?? []).flatMap(({ index }) => {
      const utxo = tracked.get(outpointOf(txid, index))

      return utxo ? [{ index, utxo }] : []
    }),
  }
}

/** Which way native funds went between the node's wallet and its old asset wallet; null: neither. */
function oldWalletMoveOf(lightningNet: bigint, oldWalletNet: bigint): OldWalletMove | null {
  if (lightningNet < 0n && oldWalletNet > 0n && oldWalletNet <= -lightningNet) {
    return 'to-asset-wallet'
  }

  return lightningNet > 0n && oldWalletNet < 0n ? 'from-asset-wallet' : null
}

/**
 * What a node transaction did, by light-app's Transactions tab (`TransactionsTab.kt:200-260`), for
 * Advanced › Node history: the issued assets that moved, plus the node's net native funds; a move
 * to or from the old asset wallet and a transaction that only regrouped the node's own outputs
 * read as transfers.
 */
export function historyEntryOf(
  transaction: LightningNodeTransaction,
  { tracked }: NodeHistory,
  nativeAssetId: AssetId,
): Omit<LightningNodeHistoryEntry, 'at'> {
  const { lightning, assets } = transaction
  const { inputs, outputs } = trackedIoOf(transaction, tracked)

  // The fee output counts as the node's only when the node funded the transaction.
  const lightningFee = inputs.length
    ? sum((lightning?.outputs ?? []).filter(output => output.isFee).map(o => BigInt(o.amount)))
    : 0n
  const lightningNet =
    sum(outputs.map(({ utxo }) => BigInt(utxo.amount))) -
    sum(inputs.map(({ utxo }) => BigInt(utxo.amount))) +
    lightningFee
  const fee = (lightningFee + BigInt(assets?.fee ?? '0')).toString()

  const assetAmounts = assets?.amounts ?? []
  const oldWalletNet = sum(
    assetAmounts.filter(a => a.assetId === nativeAssetId).map(a => BigInt(a.amount)),
  )
  const assetLines = assetAmounts
    .filter(a => a.assetId !== nativeAssetId && BigInt(a.amount) !== 0n)
    .map(a => ({ amount: BigInt(a.amount), assetId: a.assetId, transfer: false }))

  const oldWalletMove = oldWalletMoveOf(lightningNet, oldWalletNet)

  const lines = (() => {
    if (oldWalletMove) {
      const amount = oldWalletMove === 'to-asset-wallet' ? oldWalletNet : lightningNet

      return [...assetLines, { amount, assetId: nativeAssetId, transfer: true }]
    }
    if (lightning !== null && (lightningNet !== 0n || !assetLines.length)) {
      return [...assetLines, { amount: lightningNet, assetId: nativeAssetId, transfer: false }]
    }
    if (assetLines.length) return assetLines

    return [{ amount: oldWalletNet, assetId: nativeAssetId, transfer: false }]
  })()
  const entry = (kind: LightningNodeHistoryEntry['kind'], shown: typeof lines) => ({
    fee,
    inputs,
    kind,
    lines: shown.map(({ amount, assetId, transfer }): NodeTransactionLine => ({
      amount: amount.toString(),
      assetId,
      transfer,
    })),
    outputs,
    transaction,
  })

  if (lines.some(line => line.amount !== 0n)) return entry(oldWalletMove ?? 'move', lines)

  // Nothing net, the fee aside: the node regrouped its own outputs. Show what moved.
  const lightningMoved = inputs.length ? sum(outputs.map(({ utxo }) => BigInt(utxo.amount))) : 0n
  const moved = new Map<string, bigint>()

  for (const output of assets?.outputs ?? []) {
    const amount = BigInt(output.amount)

    if (amount > 0n) moved.set(output.assetId, (moved.get(output.assetId) ?? 0n) + amount)
  }
  moved.set(nativeAssetId, (moved.get(nativeAssetId) ?? 0n) + lightningMoved)

  const movedLines = [...moved]
    .filter(([, amount]) => amount !== 0n)
    .map(([assetId, amount]) => ({ amount, assetId, transfer: true }))

  return entry('regroup', movedLines.length ? movedLines : lines)
}

/**
 * A node transaction as light-app's Home lists it (`MainTab.kt:160-176`); null when it moved
 * nothing in any asset.
 */
export function nodeActivityOf(
  transaction: LightningNodeTransaction,
  { tracked }: NodeHistory,
  nativeAssetId: AssetId,
): LightningNodeActivity | null {
  const { inputs, outputs } = trackedIoOf(transaction, tracked)
  const lightningNet =
    sum(outputs.map(({ utxo }) => BigInt(utxo.amount))) -
    sum(inputs.map(({ utxo }) => BigInt(utxo.amount)))
  const amounts = transaction.assets?.amounts ?? []
  const issued = amounts.find(a => a.assetId !== nativeAssetId && BigInt(a.amount) !== 0n)
  const oldWalletNet = sum(
    amounts.filter(a => a.assetId === nativeAssetId).map(a => BigInt(a.amount)),
  )
  const oldWalletMove = oldWalletMoveOf(lightningNet, oldWalletNet)
  const activity = (kind: LightningNodeActivity['kind'], assetId: AssetId, amount: bigint) => ({
    amount: amount.toString(),
    assetId,
    kind,
    transaction,
  })

  if (issued) return activity('move', issued.assetId, BigInt(issued.amount))

  if (oldWalletMove === 'to-asset-wallet') {
    return activity(oldWalletMove, nativeAssetId, oldWalletNet)
  }

  if (lightningNet !== 0n) return activity(oldWalletMove ?? 'move', nativeAssetId, lightningNet)
  if (oldWalletNet !== 0n) return activity('move', nativeAssetId, oldWalletNet)

  return null
}

/** The node's on-chain history from its provider reads. */
export function readNodeHistory(
  ids: LightningAssetIds,
  {
    assetTransactions,
    transactions,
    utxos,
  }: {
    transactions: readonly ProviderNodeTransaction[]
    assetTransactions: readonly ProviderAssetTransaction[]
    utxos: readonly ProviderUtxo[]
  },
): NodeHistory {
  return {
    tracked: new Map(
      utxos
        .filter(utxo => utxo.providerAssetId === ids.providerNative.id)
        .map(({ providerAssetId, ...utxo }) => [
          outpointOf(utxo.txid, utxo.vout),
          { ...utxo, assetId: ids.toWallet(providerAssetId) },
        ]),
    ),
    transactions: mergeNodeTransactions(ids, transactions, assetTransactions),
  }
}
