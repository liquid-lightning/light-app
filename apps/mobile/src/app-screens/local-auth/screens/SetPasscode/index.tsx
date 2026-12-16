import { Button, FieldError } from 'heroui-native'
import { LockKeyholeIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { PasscodeDots } from '@/common/LocalAuthForm/PasscodeDots'
import { useOpenWalletSession } from '@/common/use-open-wallet-session'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { localAuthStore } from '@/store/modules/local-auth'
import { useAppPaddings } from '@/theme/utils'
import { UiIconBadge } from '@/ui/UiIconBadge'
import UiNumPad from '@/ui/UiNumPad'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'set-passcode' })

const PASSCODE_LENGTH = 4

export default function SetPasscode() {
  const { t } = useTranslation()
  const enrollPasscode = localAuthStore.useSetPasscode()
  const openWalletSession = useOpenWalletSession()

  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()

  const [passcode, setPasscode] = useState('')
  // Holds the first entry while the user re-types it. Null means we are still
  // on the first step.
  const [firstEntry, setFirstEntry] = useState<string | null>(null)
  const [hasMismatch, setHasMismatch] = useState(false)

  const isConfirming = firstEntry !== null
  const isPasscodeComplete = passcode.length === PASSCODE_LENGTH

  const submit = async () => {
    if (!isPasscodeComplete) return

    if (!isConfirming) {
      setFirstEntry(passcode)
      setPasscode('')
      return
    }

    if (passcode !== firstEntry) {
      setFirstEntry(null)
      setPasscode('')
      setHasMismatch(true)
      return
    }

    try {
      await enrollPasscode(passcode)
      openWalletSession()
    } catch (error) {
      log.error('Storing the passcode failed', error)

      void emitter.emit('error', {
        message: t('Could not save your passcode. Please try again.'),
      })
    }
  }

  const handleSetPasscode = (value: string) => {
    if (value.length > PASSCODE_LENGTH) return

    setHasMismatch(false)
    setPasscode(value)
  }

  const copy = (() => {
    if (isConfirming) {
      return {
        title: t('Confirm Your Passcode'),
        hint: t('Re-enter your passcode to confirm'),
      }
    }

    return {
      title: t('Create Your Passcode'),
      hint: t('Enter a {{length}}-digit code to secure your app', { length: PASSCODE_LENGTH }),
    }
  })()

  const buttonLabel = (() => {
    if (!isPasscodeComplete) {
      return t('Enter {{count}} more digit', { count: PASSCODE_LENGTH - passcode.length })
    }

    if (isConfirming) return t('Confirm Passcode')

    return t('Continue')
  })()

  return (
    <View
      style={{
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingLeft: appPaddings.left,
        paddingRight: appPaddings.right,
      }}
      className='bg-background flex-1'
    >
      {/* Header Section */}
      <View className='mt-8 items-center'>
        <UiIconBadge icon={LockKeyholeIcon} tone='accent' size='md' className='mb-5' />

        <UiText variant='headline-small' className='text-foreground mb-2 text-center'>
          {copy.title}
        </UiText>

        <UiText variant='body-small' className='text-muted text-center'>
          {copy.hint}
        </UiText>
      </View>

      {/* Passcode Dots */}
      <View className='mt-10 items-center'>
        <PasscodeDots length={PASSCODE_LENGTH} entered={passcode.length} />

        <FieldError isInvalid={hasMismatch} className='mt-3'>
          {t("Those passcodes didn't match. Start again.")}
        </FieldError>
        {/* The dots already read the count out. */}
        {!hasMismatch && (
          <UiText variant='caption2' aria-hidden className='text-muted mt-3'>
            {t('{{entered}} of {{total}} digits entered', {
              entered: passcode.length,
              total: PASSCODE_LENGTH,
            })}
          </UiText>
        )}
      </View>

      {/* NumPad Section */}
      <View className='mt-auto'>
        <UiNumPad
          value={passcode}
          onValueChange={handleSetPasscode}
          deleteLabel={t('Delete')}
          className='mb-6'
        />

        <Button size='lg' onPress={submit} isDisabled={!isPasscodeComplete}>
          {buttonLabel}
        </Button>
      </View>
    </View>
  )
}
