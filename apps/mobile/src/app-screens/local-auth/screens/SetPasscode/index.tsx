import { Button, FieldError } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { AuthHeader } from '@/common/LocalAuthForm/AuthHeader'
import { PasscodeWells } from '@/common/LocalAuthForm/PasscodeWells'
import { useOpenWalletSession } from '@/common/use-open-wallet-session'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { BiometricStatuses, localAuthStore } from '@/store/modules/local-auth'
import { cn, useAppPaddings } from '@/theme/utils'
import UiNumPad from '@/ui/UiNumPad'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'set-passcode' })

const PASSCODE_LENGTH = 4
// How long a mismatch stays red before both rows clear.
const MISMATCH_MS = 600

/**
 * The passcode setup: the new passcode and its repeat as two rows of wells.
 * One entry runs through both rows, so the fourth digit moves on to the repeat
 * by itself, and delete on an empty repeat goes back into the new passcode.
 */
export default function SetPasscode() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const enrollPasscode = localAuthStore.useSetPasscode()
  const disablePasscode = localAuthStore.useDisablePasscode()
  const openWalletSession = useOpenWalletSession()
  // Local auth is mandatory: declining the passcode is only possible while
  // biometrics already guard the app.
  const canCancel = localAuthStore.useLocalAuthStore(
    state => state.biometricStatus === BiometricStatuses.Enabled,
  )

  const [entry, setEntry] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  // The red repeat, while the keys wait for both rows to clear.
  const [isMismatchShown, setIsMismatchShown] = useState(false)
  // The note under the rows, until the next key.
  const [hasMismatch, setHasMismatch] = useState(false)

  const passcode = entry.slice(0, PASSCODE_LENGTH)
  const repeat = entry.slice(PASSCODE_LENGTH)
  const isRepeating = passcode.length === PASSCODE_LENGTH

  const save = async () => {
    setIsSaving(true)

    try {
      await enrollPasscode(passcode)
      openWalletSession()
    } catch (error) {
      log.error('Storing the passcode failed', error)

      void emitter.emit('error', {
        message: t('Could not save your passcode. Please try again.'),
      })

      setEntry('')
    } finally {
      setIsSaving(false)
    }
  }

  const handleEntry = (value: string) => {
    if (isSaving || isMismatchShown || value.length > PASSCODE_LENGTH * 2) return

    setHasMismatch(false)
    setEntry(value)

    if (value.length < PASSCODE_LENGTH * 2) return

    if (value.slice(PASSCODE_LENGTH) === value.slice(0, PASSCODE_LENGTH)) {
      void save()
      return
    }

    setIsMismatchShown(true)
    setHasMismatch(true)
    setTimeout(() => {
      setEntry('')
      setIsMismatchShown(false)
    }, MISMATCH_MS)
  }

  // Biometrics stay the method that guards the app. A lock during the setup
  // leaves this the last step before the wallet opens.
  const cancel = () => {
    void disablePasscode().then(openWalletSession)
  }

  return (
    <View
      style={{
        // Level with the onboarding titles, which sit under a native header.
        paddingTop: appPaddings.top + 52,
        paddingBottom: appPaddings.bottom + 8,
        paddingLeft: appPaddings.left,
        paddingRight: appPaddings.right,
      }}
      className='bg-background flex-1'
    >
      <View className='readable-column flex-1'>
        <AuthHeader
          title={t('Set a passcode')}
          hint={t(
            'It opens the wallet on this phone. Forget it, and only your recovery phrase brings the wallet back.',
          )}
        />

        <View className='mt-8 gap-6'>
          <View className='gap-3'>
            <UiText variant='title-small' className={cn(isRepeating && 'text-muted')}>
              {t('New passcode')}
            </UiText>
            <PasscodeWells length={PASSCODE_LENGTH} entered={passcode.length} />
          </View>

          <View className='gap-3'>
            <UiText variant='title-small' className={cn(!isRepeating && 'text-muted')}>
              {t('Repeat it')}
            </UiText>
            <PasscodeWells
              length={PASSCODE_LENGTH}
              entered={repeat.length}
              hasError={isMismatchShown}
            />
          </View>

          <FieldError isInvalid={hasMismatch}>
            {t("Those passcodes didn't match. Start again.")}
          </FieldError>
        </View>

        <UiNumPad
          value={entry}
          onValueChange={handleEntry}
          deleteLabel={t('Delete')}
          extra={
            canCancel && (
              <Button variant='ghost' onPress={cancel}>
                {t('Cancel')}
              </Button>
            )
          }
          className='mt-auto'
        />
      </View>
    </View>
  )
}
