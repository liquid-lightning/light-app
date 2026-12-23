import type { WalletTxOutLike, WolletLike } from '@repo/wallet-native'

import type { LiquidActivityEntry } from '../../../application/backends/LiquidWalletBackend'

/** What a transfer can spend of `rawAssetId`: LWK's confidential balance and the explicit coins. */
export function readWalletBalanceForAsset(wollet: WolletLike, rawAssetId: string): string {
  return wollet
    .explicitUtxos()
    .map(utxo => utxo.unblinded())
    .filter(secrets => secrets.asset() === rawAssetId)
    .reduce((sum, secrets) => sum + secrets.value(), wollet.balance().get(rawAssetId) ?? 0n)
    .toString()
}

export function readWalletActivity(
  wollet: WolletLike,
  rawAssetId: string | null,
): LiquidActivityEntry[] {
  const entries = wollet.transactions().flatMap(walletTx => {
    const nets = new Map<string, bigint>()
    const add = (asset: string, amount: bigint) => nets.set(asset, (nets.get(asset) ?? 0n) + amount)

    for (const [asset, amount] of walletTx.balance()) add(asset, amount)
    for (const output of walletTx.outputs()) addExplicit(output, 1n, add)
    for (const input of walletTx.inputs()) addExplicit(input, -1n, add)

    const changes = [...nets]
      .filter(([asset, amount]) => amount !== 0n && (rawAssetId === null || asset === rawAssetId))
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
