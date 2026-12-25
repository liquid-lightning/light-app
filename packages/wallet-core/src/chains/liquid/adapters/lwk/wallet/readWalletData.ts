import type { WalletTxOutLike, WolletLike } from '@repo/wallet-native'

import type { LiquidActivityEntry } from '../../../application/backends/LiquidWalletBackend'

/**
 * The unspent coins summed per asset: LWK's confidential balance and the explicit coins. What the
 * wallet shows is thereby what a transfer can spend; no coin or transaction is read out for it.
 */
function sumCoins(wollet: WolletLike): Map<string, bigint> {
  const balances = new Map(wollet.balance())

  for (const utxo of wollet.explicitUtxos()) {
    const secrets = utxo.unblinded()
    const asset = secrets.asset()

    balances.set(asset, (balances.get(asset) ?? 0n) + secrets.value())
  }

  return balances
}

/** See `sumCoins`. */
export function readWalletBalanceForAsset(wollet: WolletLike, rawAssetId: string): string {
  return (sumCoins(wollet).get(rawAssetId) ?? 0n).toString()
}

/**
 * The balance per asset of `wollet`, whose history is `activity`, one it spent to the last unit included at
 * zero: its history is still the wallet's, and only this list names it.
 */
export function readAssetBalances(
  wollet: WolletLike,
  activity: readonly LiquidActivityEntry[],
): Map<string, bigint> {
  const balances = sumCoins(wollet)

  for (const { changes } of activity) {
    for (const { rawAssetId } of changes) {
      if (!balances.has(rawAssetId)) balances.set(rawAssetId, 0n)
    }
  }

  return balances
}

/** The entries that changed `rawAssetId`, that change alone; all of them for null. */
export function activityOfAsset(
  activity: LiquidActivityEntry[],
  rawAssetId: string | null,
): LiquidActivityEntry[] {
  if (rawAssetId === null) return activity

  return activity.flatMap(entry => {
    const changes = entry.changes.filter(change => change.rawAssetId === rawAssetId)

    return changes.length === 0 ? [] : [{ ...entry, changes }]
  })
}

/**
 * The wallet's transactions, the unconfirmed ones first, then newest first. Native calls on the
 * JS thread for each of them: read once per scan, never per page.
 */
export function readWalletActivity(wollet: WolletLike): LiquidActivityEntry[] {
  const entries = wollet.transactions().flatMap(walletTx => {
    const nets = new Map<string, bigint>()
    const add = (asset: string, amount: bigint) => nets.set(asset, (nets.get(asset) ?? 0n) + amount)

    for (const [asset, amount] of walletTx.balance()) add(asset, amount)
    for (const output of walletTx.outputs()) addExplicit(output, 1n, add)
    for (const input of walletTx.inputs()) addExplicit(input, -1n, add)

    const changes = [...nets]
      .filter(([, amount]) => amount !== 0n)
      .map(([asset, amount]) => ({ amountSats: amount.toString(), rawAssetId: asset }))

    if (changes.length === 0) return []

    return [
      {
        changes,
        feeSats: walletTx.fee().toString(),
        timestamp: walletTx.timestamp() ?? null,
        txid: walletTx.txid().toString(),
      } satisfies LiquidActivityEntry,
    ]
  })

  return [...entries].sort(
    (a, b) => (b.timestamp ?? Number.POSITIVE_INFINITY) - (a.timestamp ?? Number.POSITIVE_INFINITY),
  )
}

function addExplicit(
  txOut: WalletTxOutLike | undefined,
  sign: bigint,
  add: (asset: string, amount: bigint) => void,
): void {
  const secrets = txOut?.unblinded()

  if (secrets?.isExplicit()) add(secrets.asset(), sign * secrets.value())
}
