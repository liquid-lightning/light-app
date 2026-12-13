import type { TransferQuote } from '../accounts/types'

export type SendReviewData = {
  quotes: TransferQuote[]
  recipientAddress: string
  recipientConfidential: boolean
}
