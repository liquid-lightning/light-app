import type { ConfirmationRequest } from '@repo/wallet-core'
import { Button } from 'heroui-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletCore } from '@/core/wallet'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

import { useConfirmationEntry } from '../confirmation-entry'
import { ConfirmationLayout, type ShownNetwork } from './ConfirmationLayout'

type Props = {
  request: ConfirmationRequest
  /** The networks asked for, where the request names no one network of its own. */
  networks?: readonly ShownNetwork[]
  notice?: ReactNode
  title: string
  statement?: ReactNode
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
 * approved request completes, both actions wait. For a dapp that is not the
 * site it claims to be, Reject is the main action and going on reads as the risk it is.
 */
export function ConfirmationPage({
  request,
  networks = request.chain && [request.chain],
  notice,
  title,
  statement,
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
  const isImpersonating = request.requester?.verified.validation === 'INVALID'
  const reject = () => walletCore.confirmations.dismiss(id)

  return (
    <ConfirmationLayout
      requester={request.requester}
      networks={networks}
      notice={notice}
      title={title}
      statement={statement}
      footer={
        <>
          {signer !== undefined && (
            <UiText variant='body-small' className='text-muted text-center'>
              {signer}
            </UiText>
          )}
          {(() => {
            if (isImpersonating) {
              return (
                <View className='gap-2'>
                  <Button size='lg' isDisabled={isBusy} onPress={reject}>
                    {rejectLabel}
                  </Button>
                  <UiButtonPending
                    variant='ghost'
                    isPending={isBusy}
                    isDisabled={!canConfirm}
                    onPress={onConfirm}
                  >
                    <UiText className='text-danger'>
                      {t('{{action}} anyway', { action: confirmLabel })}
                    </UiText>
                  </UiButtonPending>
                </View>
              )
            }

            return (
              <View className='flex-row gap-3'>
                <Button
                  variant='tertiary'
                  size='lg'
                  className='flex-1'
                  isDisabled={isBusy}
                  onPress={reject}
                >
                  {rejectLabel}
                </Button>
                <UiButtonPending
                  size='lg'
                  className='flex-1'
                  isPending={isBusy}
                  isDisabled={!canConfirm}
                  onPress={onConfirm}
                >
                  {confirmLabel}
                </UiButtonPending>
              </View>
            )
          })()}
        </>
      }
    >
      {children}
    </ConfirmationLayout>
  )
}
