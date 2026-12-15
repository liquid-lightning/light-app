import type { ConfirmationRequest } from '@repo/wallet-core'
import { Button } from 'heroui-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletCore } from '@/core/wallet'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

import { useConfirmationEntry } from '../confirmation-entry'
import { ConfirmationLayout } from './ConfirmationLayout'

type Props = {
  request: ConfirmationRequest
  /** The page body warns of a `mismatch` requester itself; see `ConfirmationLayout`. */
  warnsOfMismatch?: boolean
  title: string
  statement?: ReactNode
  network?: string
  signer?: string
  confirmLabel: string
  canConfirm?: boolean
  /** Answers the request; the page calls `useRespond` with its result. */
  onConfirm: () => void
  children?: ReactNode
}

/**
 * A request under review: the requester, what it asks, its details, and the
 * Reject and confirm actions. Rejecting dismisses the confirmation; while an
 * approved request completes, both actions wait.
 */
export function ConfirmationPage({
  request,
  warnsOfMismatch,
  title,
  statement,
  network,
  signer,
  confirmLabel,
  canConfirm = true,
  onConfirm,
  children,
}: Props) {
  const { t } = useTranslation()
  const { id, isBusy } = useConfirmationEntry()
  // A label the core sets is its own copy, shown as given.
  const rejectLabel = request.rejectLabel ?? t('Reject')

  return (
    <ConfirmationLayout
      requester={request.requester}
      warnsOfMismatch={warnsOfMismatch}
      network={network}
      title={title}
      statement={statement}
      footer={
        <>
          {signer !== undefined && (
            <UiText variant='body-small' className='text-muted text-center'>
              {signer}
            </UiText>
          )}
          <View className='flex-row gap-3'>
            <Button
              variant='secondary'
              className='flex-1'
              isDisabled={isBusy}
              onPress={() => walletCore.confirmations.dismiss(id)}
            >
              <Button.Label>{rejectLabel}</Button.Label>
            </Button>
            <UiButtonPending
              className='flex-1'
              isPending={isBusy}
              isDisabled={isBusy || !canConfirm}
              onPress={onConfirm}
            >
              {confirmLabel}
            </UiButtonPending>
          </View>
        </>
      }
    >
      {children}
    </ConfirmationLayout>
  )
}
