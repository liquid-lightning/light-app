import type { ChainRecord } from '@repo/wallet-core'
import { router, Stack } from 'expo-router'
import { Alert, Button } from 'heroui-native'
import type { PropsWithChildren } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useWalletSelection } from '@/api/modules/wallet'
import { useStepBack } from '@/app-screens/app/hooks/use-step-back'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

import { MutationErrorAlert } from './MutationErrorAlert'

type Props = PropsWithChildren<{
  /** The Lightning network the move runs on. */
  chain: ChainRecord
  /** What confirming does, with its amount ("Withdraw 1 000 sats"). */
  title: string
  /** Where the money goes ("From your Lightning node to your wallet."). */
  description?: string
  confirmLabel: string
  /** The confirm button's label while it runs ("Sending…"). */
  pendingLabel: string
  onConfirm: () => void
  /** The confirmed move is running. */
  isPending: boolean
  /**
   * The confirmed move failed in a way that may still have moved the money
   * (its source's rule, e.g. `isLightningOutcomeUnknown`). The review locks:
   * no Back, no edits (the children disable their inputs), no leaving but Done.
   */
  outcomeUnknown: boolean
  /** Why the last confirm failed; null when it did not. Replaced by the lock's copy once the outcome is unknown. */
  failure: string | null
  /** Back to the move's form, with its draft. */
  onBack: () => void
}>

/**
 * The review step of a Lightning move of money: the account and its Lightning
 * network, what confirming does, the caller's details, and Back + confirm.
 * Leaving mid-move is blocked; any way
 * back returns to the form. Once the outcome is unknown, a new review would
 * get a new idempotency key and could move the money twice, so the review
 * only says to check Activity and offers Done.
 */
export function ReviewPage({
  chain,
  title,
  description,
  confirmLabel,
  pendingLabel,
  onConfirm,
  isPending,
  outcomeUnknown,
  failure,
  onBack,
  children,
}: Props) {
  const { t } = useTranslation()
  const { accountGroup } = useWalletSelection()
  // Done is the one way out of a locked review.
  const leaveBy = useStepBack({ onBack: isPending || outcomeUnknown ? null : onBack })
  const leave = () => leaveBy(() => router.dismissTo('/'))

  return (
    <UiPage
      isKeyboardAware
      footer={(() => {
        if (outcomeUnknown) return <Button onPress={leave}>{t('Done')}</Button>

        return (
          <View className='flex-row gap-3'>
            <Button variant='secondary' className='flex-1' isDisabled={isPending} onPress={onBack}>
              {t('Back')}
            </Button>
            <UiButtonPending
              className='flex-1'
              isPending={isPending}
              pendingLabel={pendingLabel}
              onPress={onConfirm}
            >
              {confirmLabel}
            </UiButtonPending>
          </View>
        )
      })()}
    >
      <Stack.Screen
        options={{ gestureEnabled: false, headerBackVisible: !isPending && !outcomeUnknown }}
      />

      <View className='gap-1'>
        <UiText variant='body-medium' className='text-muted'>
          {t('Account: {{account}} • {{network}}', {
            account: accountGroup.name,
            network: chain.name,
          })}
        </UiText>
        <UiText variant='headline-small'>{title}</UiText>
        {description && (
          <UiText variant='body-medium' className='text-muted'>
            {description}
          </UiText>
        )}
      </View>

      {children}

      {(() => {
        if (outcomeUnknown) {
          return (
            <Alert status='warning'>
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{t('This may have been sent')}</Alert.Title>
                <Alert.Description>
                  {t('Check your activity to see whether it went through before you try again.')}
                </Alert.Description>
              </Alert.Content>
            </Alert>
          )
        }
        if (failure !== null) return <MutationErrorAlert message={failure} />

        return null
      })()}
    </UiPage>
  )
}
