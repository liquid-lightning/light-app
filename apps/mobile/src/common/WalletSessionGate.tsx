import { isSecureVaultError, type SecureVaultErrorCode } from '@repo/wallet-core'
import { useMutation, useMutationState } from '@tanstack/react-query'
import { Button, Spinner } from 'heroui-native'
import { ShieldAlertIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletKeys, walletMutations } from '@/api/modules/wallet'
import ResetWalletDialog from '@/common/ResetWalletDialog'
import { walletSessionStore } from '@/store/modules/wallet-session'
import { useAppPaddings } from '@/theme/utils'
import { UiIconBadge } from '@/ui/UiIconBadge'
import { UiText } from '@/ui/UiText'

// The vault itself can no longer be opened here (lost or wrong data key,
// damaged records). Retrying cannot help; only a reset and a restore can.
const UNRECOVERABLE_CODES: SecureVaultErrorCode[] = [
  'data-key-missing',
  'data-key-invalid',
  'meta-corrupt',
  'item-corrupt',
]

/**
 * Shows the wallet session opening once local auth has passed: the wallet
 * onboarding produced being stored, or the stored one being unlocked. The
 * local-auth success that passed starts the open (`useOpenWalletSession`);
 * this follows the latest one and offers the way out when it fails. Success
 * needs no navigation: the session status flips and the root layout renders
 * the app.
 */
export default function WalletSessionGate() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const isCreating = walletSessionStore.useHasPendingWallet()
  const openSession = useMutation(walletMutations.openSession(isCreating))
  const latestOpen = useMutationState({
    filters: { mutationKey: walletKeys.openSession() },
    select: mutation => mutation.state,
  }).at(-1)

  const [isResetOpen, setIsResetOpen] = useState(false)

  // Local auth passes in its own store update, and its handler starts the open
  // right after it. Until then there is no open: finished ones leave the cache
  // when local auth is owed again (wallet API module), so this shows opening.
  const status = (() => {
    if (latestOpen?.status !== 'error') return 'pending'

    const isUnrecoverable = UNRECOVERABLE_CODES.some(code =>
      isSecureVaultError(latestOpen.error, code),
    )

    return isUnrecoverable ? 'unrecoverable' : 'failed'
  })()

  return (
    <View
      style={{
        paddingTop: appPaddings.top,
        paddingBottom: appPaddings.bottom,
        paddingLeft: appPaddings.left,
        paddingRight: appPaddings.right,
      }}
      className='bg-background flex-1'
    >
      {(() => {
        if (status === 'pending') {
          return (
            <View className='flex-1 items-center justify-center'>
              <Spinner
                size='lg'
                accessibilityLabel={isCreating ? t('Creating the wallet') : t('Opening the wallet')}
              />
            </View>
          )
        }

        if (status === 'unrecoverable') {
          return (
            <>
              <GateMessage
                message={t(
                  "This wallet can't be opened on this device. Reset it and restore it with the recovery phrase.",
                )}
              />
              <View className='pb-2'>
                <Button size='lg' variant='danger' onPress={() => setIsResetOpen(true)}>
                  {t('Reset wallet')}
                </Button>
              </View>
              <ResetWalletDialog isOpen={isResetOpen} onOpenChange={setIsResetOpen} />
            </>
          )
        }

        return (
          <>
            <GateMessage
              message={
                isCreating
                  ? t("Couldn't create the wallet. Try again.")
                  : t("Couldn't open the wallet.")
              }
            />
            <View className='gap-3 pb-2'>
              {/* A repeated store joins the first through the pending wallet's idempotency key. */}
              <Button size='lg' onPress={() => openSession.mutate()}>
                {t('Try again')}
              </Button>
              <Button size='lg' variant='secondary' onPress={walletSessionStore.lock}>
                {t('Lock')}
              </Button>
            </View>
          </>
        )
      })()}
    </View>
  )
}

function GateMessage({ message }: { message: string }) {
  return (
    <View className='my-auto items-center'>
      <UiIconBadge icon={ShieldAlertIcon} tone='danger' size={40} className='mb-6' />
      <UiText variant='body-large' className='max-w-80 text-center'>
        {message}
      </UiText>
    </View>
  )
}
