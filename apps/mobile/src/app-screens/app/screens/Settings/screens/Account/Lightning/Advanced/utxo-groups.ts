import type { AssetId, LightningUtxo, Msat } from '@repo/wallet-core'

/** The node's outputs of one asset. */
export type UtxoGroup = {
  assetId: AssetId
  utxos: LightningUtxo[]
  total: Msat
}

/** Outputs by asset: the native coin, then the issued assets as they come. */
export function groupUtxos(
  utxos: readonly LightningUtxo[],
  isNative: (assetId: AssetId) => boolean,
): UtxoGroup[] {
  const groups = new Map<AssetId, UtxoGroup>()

  for (const utxo of utxos) {
    const group = groups.get(utxo.assetId)

    if (group) {
      group.utxos.push(utxo)
      group.total = (BigInt(group.total) + BigInt(utxo.amount)).toString()
    } else {
      groups.set(utxo.assetId, { assetId: utxo.assetId, utxos: [utxo], total: utxo.amount })
    }
  }

  return [...groups.values()].sort(
    (a, b) => Number(isNative(b.assetId)) - Number(isNative(a.assetId)),
  )
}
