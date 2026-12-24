import type { ConfirmationAccount } from '../../../../../accounts/accountGroups'
import { hasKind } from '../../../../../shared/guards'
import type { KnownAsset } from '../../confirmationFacts'
import type { SpeedQuote } from '../../feeSpeeds'

export const SEND_TRANSFER_CONFIRMATION_KIND = 'liquid.sendTransfer'

/** A dapp's transfer as its confirmation shows it, quoted at each Liquid block target. */
export type SendReviewData = {
  quotes: SpeedQuote[]
  recipientAddress: string
  recipientConfidential: boolean
}

export type SendTransferConfirmationData = ConfirmationAccount & {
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
