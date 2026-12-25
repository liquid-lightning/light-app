import type { AssetId, LightningUtxo, Msat } from '@repo/wallet-core'

/** The node's outputs of one asset; its coin that pays issued assets' fees stands apart. */
export type UtxoGroup = {
  key: string
  assetId: AssetId
  /** The native coin of the asset wallet: the fee balance, which channels can't use. */
  isFeeBalance: boolean
  utxos: LightningUtxo[]
  total: Msat
}

/** Outputs by asset: the native coin, its fee balance, then the issued assets as they come. */
export function groupUtxos(
  utxos: readonly LightningUtxo[],
  isNative: (assetId: AssetId) => boolean,
): UtxoGroup[] {
  const groups = new Map<string, UtxoGroup>()

  for (const utxo of utxos) {
    const isFeeBalance = utxo.wallet === 'assets' && isNative(utxo.assetId)
    const key = isFeeBalance ? `fee-balance:${utxo.assetId}` : utxo.assetId
    const group = groups.get(key)

    if (group) {
      group.utxos.push(utxo)
      group.total = (BigInt(group.total) + BigInt(utxo.amount)).toString()
    } else {
      groups.set(key, {
        key,
        assetId: utxo.assetId,
        isFeeBalance,
        utxos: [utxo],
        total: utxo.amount,
      })
    }
  }

  const rankOf = ({ assetId, isFeeBalance }: UtxoGroup) => {
    if (isFeeBalance) return 1

    return isNative(assetId) ? 0 : 2
  }

  return [...groups.values()].sort((a, b) => rankOf(a) - rankOf(b))
}
