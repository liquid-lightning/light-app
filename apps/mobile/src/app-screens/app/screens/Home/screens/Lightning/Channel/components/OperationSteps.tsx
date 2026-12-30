import type { LightningOperation, LightningOperationStep } from '@repo/wallet-core'
import { ListGroup, Separator, Spinner } from 'heroui-native'
import { CheckIcon } from 'lucide-react-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import {
  isFeeTopUp,
  useOperationText,
} from '@/app-screens/app/screens/Home/hooks/use-operation-text'
import { type MsatDisplayAsset, useMsatFormat } from '@/common/lightning/use-msat-format'
import { shortId } from '@/helpers/formatters'
import { UiDeboss } from '@/ui/UiDeboss'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

const MARK_SIZE = 28

type Props = {
  operation: LightningOperation
  /** The operation's asset. */
  asset: MsatDisplayAsset
  /** What the network fees are paid in; unknown until the node's assets are read. */
  native: MsatDisplayAsset | undefined
}

/** An operation's steps in order: done with its transaction, under way, failed and why, or next. */
export function OperationSteps({ operation, asset, native }: Props) {
  return (
    <ListGroup>
      {operation.steps.map((step, index) => (
        <Fragment key={index}>
          {index > 0 && <Separator />}
          <StepRow
            step={step}
            number={index + 1}
            operation={operation}
            asset={asset}
            native={native}
          />
        </Fragment>
      ))}
    </ListGroup>
  )
}

function StepRow({
  step,
  number,
  operation,
  asset,
  native,
}: Props & { step: LightningOperationStep; number: number }) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const text = useOperationText()

  // Whole phrases per state: the languages do not build one from the other.
  const titles = {
    'top-up': {
      waiting: t('Send to your Lightning node'),
      sent: t('Sending to your Lightning node'),
      done: t('Sent to your Lightning node'),
    },
    'fee-top-up': {
      waiting: t('Send network fees to your node'),
      sent: t('Sending network fees to your node'),
      done: t('Sent network fees to your node'),
    },
    open: {
      waiting: t('Open the channel'),
      sent: t('Opening the channel'),
      done: t('Opened the channel'),
    },
    close: {
      waiting: t('Close the channel'),
      sent: t('Closing the channel'),
      done: t('Closed the channel'),
    },
    withdraw: {
      waiting: t('Move to your wallet'),
      sent: t('Moving to your wallet'),
      done: t('Moved to your wallet'),
    },
  }[isFeeTopUp(operation, step) ? 'fee-top-up' : step.kind]

  const isFailed = step.status === 'failed'
  const title = step.status === 'failed' ? text.failure(step.kind) : titles[step.status]

  const description = (() => {
    switch (step.status) {
      case 'sent':
        return t('Waiting for confirmation')
      case 'done':
        return step.txid === null
          ? t('Confirmed')
          : t('Confirmed · {{txid}}', { txid: shortId(step.txid, 6, 4) })
      case 'waiting':
        return step.fee !== null && native
          ? t('Next · network fee about {{fee}}', {
              fee: format(step.fee, native, { hideable: false }),
            })
          : t('Next')
      case 'failed': {
        const reason = text.failureReason(operation)
        // An opening tops the node up before the money is all there; a closing or a move to the
        // wallet only sends the fees, its money being on the node already.
        const isOnNode =
          step.kind === 'open' ||
          step.kind === 'withdraw' ||
          (operation.kind !== 'open-channel' && isFeeTopUp(operation, step))

        return isOnNode
          ? t('{{reason}} Your {{amount}} is on your node.', {
              amount: format(operation.amount, asset, { hideable: false }),
              reason,
            })
          : reason
      }
    }
  })()

  const mark = (() => {
    switch (step.status) {
      case 'done':
        return (
          <View
            className='bg-accent items-center justify-center rounded-full'
            style={{ width: MARK_SIZE, height: MARK_SIZE }}
          >
            <UiLucideIcon as={CheckIcon} size={16} className='text-accent-foreground' />
          </View>
        )
      case 'failed':
        return (
          <View
            className='bg-danger-soft items-center justify-center rounded-full'
            style={{ width: MARK_SIZE, height: MARK_SIZE }}
          >
            <UiText variant='title-small' className='text-danger'>
              !
            </UiText>
          </View>
        )
      case 'sent':
      case 'waiting':
        return (
          <UiDeboss
            depth='shallow'
            on='raised'
            className='items-center justify-center'
            style={{ width: MARK_SIZE, height: MARK_SIZE }}
          >
            {step.status === 'sent' && <Spinner size='sm' className='size-4' />}
            {step.status === 'waiting' && (
              <UiText variant='label-medium' className='text-muted tabular-nums'>
                {number}
              </UiText>
            )}
          </UiDeboss>
        )
    }
  })()

  return (
    <ListGroup.Item className='items-start' accessible>
      <ListGroup.ItemPrefix>{mark}</ListGroup.ItemPrefix>
      <ListGroup.ItemContent>
        <ListGroup.ItemTitle>{title}</ListGroup.ItemTitle>
        <ListGroup.ItemDescription numberOfLines={isFailed ? undefined : 2}>
          {description}
        </ListGroup.ItemDescription>
      </ListGroup.ItemContent>
    </ListGroup.Item>
  )
}
