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
