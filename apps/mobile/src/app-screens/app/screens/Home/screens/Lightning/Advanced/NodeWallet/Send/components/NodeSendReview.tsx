import { isLightningOutcomeUnknown, type NodeFeeRate, type WithdrawReview } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { ListGroup } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations } from '@/api/modules/lightning'
import { SheetDetailRow } from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { ReviewPage } from '@/app-screens/app/screens/Home/components/ReviewPage'
import { FeeBalanceRow } from '@/app-screens/app/screens/Home/lightning/components/FeeBalanceRow'
import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import {
  DEFAULT_NODE_FEE_RATE,
  NodeFeeRatePicker,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/NodeFeeRatePicker'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'

import type { NodeSendMove } from './NodeSendForm'

type Props = {
  asset: LightningDisplayAsset
  review: WithdrawReview
  move: NodeSendMove
  onBack: () => void
  onSent: (txid: string) => void
}

/** The send from the node as it would go out, its fee rate (native asset), and the send itself. */
export function NodeSendReview({ asset, review, move, onBack, onSent }: Props) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const { format } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()
  const send = useMutation(lightningMutations.nodeSend(scope))
  const [feeRate, setFeeRate] = useState<NodeFeeRate>(DEFAULT_NODE_FEE_RATE)

  // Send max sends everything the node may spend: its funds, the reserve aside.
  const sent =
    typeof move.amount === 'string'
      ? move.amount
      : (BigInt(review.available) - BigInt(review.reserve ?? '0')).toString()
  const input = { ...move, ...(asset.isNative && { feeRate }) }
  const idempotencyKey = useIdempotencyKey(input)
  const outcomeUnknown = isLightningOutcomeUnknown(send.error)

  return (
    <ReviewPage
      title={t('Send {{amount}}', { amount: format(sent, asset) })}
      confirmLabel={t('Send on-chain')}
      pendingLabel={t('Broadcasting…')}
      onConfirm={() =>
        send.mutate({ ...input, idempotencyKey }, { onSuccess: ({ txid }) => onSent(txid) })
      }
      isPending={send.isPending}
      outcomeUnknown={outcomeUnknown}
      failure={
        send.error && errorMessage.ofError(send.error, t("Couldn't send from the node. Try again."))
      }
      onBack={onBack}
    >
      <ListGroup>
        <SheetDetailRow label={t('Destination address')} value={move.address} />
      </ListGroup>

      {asset.isNative && (
        <NodeFeeRatePicker
          value={feeRate}
          isDisabled={send.isPending || outcomeUnknown}
          onChange={setFeeRate}
        />
      )}

      {!asset.isNative && <FeeBalanceRow showsTopUp={false} />}
    </ReviewPage>
  )
}
