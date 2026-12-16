import type { AssetChange } from '../../../wallet/types'
import type { LiquidChainId } from '../domain/LiquidChain'
import { toLiquidAssetId } from '../domain/validation'

/** What the owned inputs of a transaction on `chainId` spend, per asset. */
export function heldCoins(
  chainId: LiquidChainId,
  coins: { amount?: string; asset?: string }[],
): AssetChange[] {
  const sums = new Map<string, bigint>()

  for (const { amount, asset } of coins) {
    if (amount !== undefined && asset !== undefined) {
      sums.set(asset, (sums.get(asset) ?? 0n) + BigInt(amount))
    }
  }

  return [...sums].map(([rawAssetId, amount]) => ({
    amount: amount.toString(),
    assetId: toLiquidAssetId(chainId, rawAssetId),
  }))
}
