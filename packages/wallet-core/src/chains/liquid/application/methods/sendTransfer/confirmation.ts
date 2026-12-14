import { hasKind } from '../../../../../shared/guards'
import type { SendReviewData } from '../../../../../shared/SendReview'
import type { KnownAsset } from '../../confirmationFacts'

export const SEND_TRANSFER_CONFIRMATION_KIND = 'liquid.sendTransfer'

export type SendTransferConfirmationData = {
  account: string
  assetId: string
  assets: Record<string, KnownAsset>
  feeAssetId: string
  kind: typeof SEND_TRANSFER_CONFIRMATION_KIND
  network: string
  review: SendReviewData
}

export function isSendTransferConfirmationData(
  data: unknown,
): data is SendTransferConfirmationData {
  if (!hasKind(data, SEND_TRANSFER_CONFIRMATION_KIND)) return false

  const candidate = data as Partial<SendTransferConfirmationData>

  return (
    typeof candidate.account === 'string' &&
    typeof candidate.assetId === 'string' &&
    typeof candidate.feeAssetId === 'string' &&
    typeof candidate.network === 'string' &&
    typeof candidate.assets === 'object' &&
    Array.isArray(candidate.review?.quotes) &&
    candidate.review.quotes.length > 0 &&
    typeof candidate.review.recipientAddress === 'string'
  )
}
