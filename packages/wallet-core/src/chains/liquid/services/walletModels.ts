import type {
  ActivityPage,
  PortfolioAsset,
  TransferFee,
  TransferReview,
} from '../../../wallet/types'
import type {
  LiquidActivityPage,
  LiquidAssetBalance,
} from '../application/backends/LiquidWalletBackend'
import { LIQUID_FAMILY } from '../chains/LiquidChainRecord'
import type { LiquidQuotedTransferReview } from '../contract'
import type { LiquidChainId } from '../domain/LiquidChain'
import type { LiquidTransferFee } from '../domain/LiquidRpc'
import { toLiquidAssetId } from '../domain/validation'

/** A scanned balance as the portfolio of every family shows it. */
export function toPortfolioAsset(
  chainId: LiquidChainId,
  { amountSats, decimals, isNative, metadata, name, rawAssetId, symbol }: LiquidAssetBalance,
): PortfolioAsset<'liquid'> {
  return {
    amount: amountSats,
    assetId: toLiquidAssetId(chainId, rawAssetId),
    decimals,
    details: metadata,
    family: LIQUID_FAMILY,
    isNative,
    name,
    symbol,
  }
}

export function toActivityPage(chainId: LiquidChainId, page: LiquidActivityPage): ActivityPage {
  return {
    isScanned: page.isScanned,
    items: page.items.map(({ changes, feeSats, timestamp, txid }) => ({
      changes: changes.map(({ amountSats, rawAssetId }) => ({
        amount: amountSats,
        assetId: toLiquidAssetId(chainId, rawAssetId),
      })),
      fee: feeSats,
      timestamp,
      txid,
    })),
    nextCursor: page.nextCursor,
  }
}

export function toTransferReview({
  amount,
  assetId,
  quotes,
  recipientAddress,
  recipientConfidential,
}: LiquidQuotedTransferReview): TransferReview<'liquid'> {
  return {
    amount,
    assetId,
    quotes: quotes.map(({ amount: quoted, feeRateSatPerKvb, feeSats, speed, targetBlocks }) => ({
      amount: quoted,
      details: { feeRateSatPerKvb, targetBlocks },
      family: LIQUID_FAMILY,
      fee: feeSats,
      speed,
    })),
    recipient: {
      address: recipientAddress,
      details: { confidential: recipientConfidential },
      family: LIQUID_FAMILY,
    },
  }
}

/** A quoted fee as the Liquid wallet builds at it. */
export function toLiquidTransferFee({ details, fee }: TransferFee<'liquid'>): LiquidTransferFee {
  return { feeRateSatPerKvb: details.feeRateSatPerKvb, feeSats: fee }
}
