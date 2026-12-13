import type { KnownAssets } from './ShownAsset'

export type TransactionReceiptData = {
  assets: KnownAssets
  changes: { amount: string; asset: string }[]
  explorerUrl?: string
  fee: string
  network: string
  txid?: string
}

function spent(sats: bigint): string {
  return (-sats).toString()
}

export function transferChanges({
  amount,
  asset,
  feeAsset,
  feeSats,
}: {
  amount: string
  asset: string
  feeAsset: string
  feeSats: string
}): TransactionReceiptData['changes'] {
  return asset === feeAsset
    ? [{ amount: spent(BigInt(amount) + BigInt(feeSats)), asset }]
    : [
        { amount: spent(BigInt(amount)), asset },
        { amount: spent(BigInt(feeSats)), asset: feeAsset },
      ]
}
