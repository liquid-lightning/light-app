import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { AuthHeader } from '@/common/LocalAuthForm/AuthHeader'
import { BiometricKey } from '@/common/LocalAuthForm/BiometricKey'
import { useBiometricMethod } from '@/common/LocalAuthForm/use-biometric-method'
import { useOpenWalletSession } from '@/common/use-open-wallet-session'
import { logger } from '@/core/logging'
import { localAuthStore } from '@/store/modules/local-auth'
import { useAppPaddings } from '@/theme/utils'
import UiLinkButtonMuted from '@/ui/UiLinkButton/muted'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'enable-biometrics' })

/**
 * The biometric setup, as the lockscreen shows biometrics later: the method's
 * mark pressed into the page, and the main button turns the method on. Both sit
 * where the lockscreen has them, so the setup is the first unlock's rehearsal.
 */
export default function EnableBiometrics() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { label } = useBiometricMethod()

  const enableBiometrics = localAuthStore.useEnableBiometrics()
  const switchToPasscodeSetup = localAuthStore.useLocalAuthStore(
    state => state.switchToPasscodeSetup,
  )
  const skipBiometricsSetup = localAuthStore.useSkipBiometricsSetup()
  const openWalletSession = useOpenWalletSession()
  // Set only when Settings asked for biometrics: another method already guards
  // the app then, so declining is safe. On first run it is the only method on
  // offer, and the one alternative is a passcode.
  const isRequestedFromSettings = localAuthStore.useLocalAuthStore(
    state => state.setupRequest !== null,
  )

  const [hasFailed, setHasFailed] = useState(false)

  // Backing out of the system prompt leaves the page as it was; a failure
  // says so on the line above the key.
  const tryToEnableBiometrics = async () => {
    setHasFailed(false)

    try {
      if (await enableBiometrics()) openWalletSession()
    } catch (error) {
      log.error('Enabling biometrics failed', error)
      setHasFailed(true)
    }
  }

  // The method already in place stays the one that guards the app. A lock
  // during the setup leaves this the last step before the wallet opens.
  const cancelBiometricsSetup = () => {
    skipBiometricsSetup()
    openWalletSession()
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
          title={t('Use {{method}}', { method: label })}
          hint={t('{{method}} opens the wallet and confirms sensitive actions on this phone.', {
            method: label,
          })}
        />

        <View className='mt-auto items-center pt-8'>
          {/* Holds its line while empty, as on the lockscreen, so the key sits where it does there. */}
          <UiText variant='body-medium' className='text-muted mb-4 min-h-6 text-center'>
            {hasFailed ? t("Couldn't turn on {{method}}. Try again.", { method: label }) : null}
          </UiText>
          <BiometricKey
            action={t('Turn on {{method}}', { method: label })}
            onPress={() => void tryToEnableBiometrics()}
            footer={
              isRequestedFromSettings ? (
                <UiLinkButtonMuted onPress={cancelBiometricsSetup} className='self-center'>
                  {t('Cancel')}
                </UiLinkButtonMuted>
              ) : (
                <UiLinkButtonMuted onPress={switchToPasscodeSetup} className='self-center'>
                  {t('Use a passcode instead')}
                </UiLinkButtonMuted>
              )
            }
          />
        </View>
      </View>
    </View>
  )
}
