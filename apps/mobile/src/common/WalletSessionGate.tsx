import { captureTraceOrigin } from '@repo/logger'
import { isSecureVaultError, type SecureVaultErrorCode } from '@repo/wallet-core'
import { Button, Spinner } from 'heroui-native'
import { ShieldAlertIcon } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import ResetWalletDialog from '@/common/ResetWalletDialog'
import { logger } from '@/core/logging'
import { walletSessionStore } from '@/store/modules/wallet-session'
import { useAppPaddings } from '@/theme/utils'
import { UiIconBadge } from '@/ui/UiIconBadge'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'wallet-session-gate' })

// The vault itself can no longer be opened here (lost or wrong data key,
// damaged records). Retrying cannot help; only a reset and a restore can.
const UNRECOVERABLE_CODES: SecureVaultErrorCode[] = [
  'data-key-missing',
  'data-key-invalid',
  'meta-corrupt',
  'item-corrupt',
]

type UnlockState = { status: 'pending' } | { status: 'unrecoverable' } | { status: 'failed' }

/**
 * Opens the wallet session once local auth has passed: stores the wallet
 * onboarding produced, or unlocks the stored one. Success needs no navigation:
 * the session status flips and the root layout renders the app.
 */
export default function WalletSessionGate() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const isCreating = walletSessionStore.useHasPendingWallet()

  const [state, setState] = useState<UnlockState>({ status: 'pending' })
  const [isResetOpen, setIsResetOpen] = useState(false)

  const didOpen = useRef(false)

  const open = useCallback(async () => {
    setState({ status: 'pending' })

    // Captured before the await so the record points at the open, not at the
    // catch that observes the rejection.
    const origin = captureTraceOrigin()

    try {
      // A repeated store (a second tap on retry) joins the one in flight
      // through the pending wallet's idempotency key.
      await (isCreating ? walletSessionStore.commitPendingWallet() : walletSessionStore.unlock())
    } catch (error) {
      const isUnrecoverable = UNRECOVERABLE_CODES.some(code => isSecureVaultError(error, code))

      log.error(
        isCreating ? 'Storing the wallet failed' : 'Unlocking the wallet session failed',
        error,
        isSecureVaultError(error) ? { code: error.code } : {},
        { originStack: origin.stack },
      )
      setState({ status: isUnrecoverable ? 'unrecoverable' : 'failed' })
    }
  }, [isCreating])

  // Opening the session is an imperative call into the wallet core that must
  // run once per mount, not once per render or per Strict Mode replay.
  useEffect(() => {
    if (didOpen.current) return
    didOpen.current = true

    void open()
  }, [open])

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
        if (state.status === 'pending') {
          return (
            <View className='flex-1 items-center justify-center'>
              <Spinner
                size='lg'
                accessibilityLabel={isCreating ? t('Creating the wallet') : t('Opening the wallet')}
              />
            </View>
          )
        }

        if (state.status === 'unrecoverable') {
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
              <Button size='lg' onPress={() => void open()}>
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
