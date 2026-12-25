import type { TransferRecipient as Recipient } from '@repo/wallet-core'

import { FamilyRecipientDetails } from '@/common/chain-families'
import { RecipientWell } from '@/common/RecipientWell'

type Props = { recipient: Recipient }

/** Where a transfer goes, and what its family says about it. */
export function TransferRecipient({ recipient }: Props) {
  return (
    <>
      <RecipientWell address={recipient.address} />
      <FamilyRecipientDetails recipient={recipient} />
    </>
  )
}
