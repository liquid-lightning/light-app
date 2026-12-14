import { BottomSheet, type BottomSheetRef, Switch } from 'heroui-native'
import { FingerprintIcon, KeyRoundIcon, ShieldCheckIcon } from 'lucide-react-native'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { SettingsMenuItem } from '@/app-screens/app/screens/Settings/components/SettingsMenuItem'
import { useConfirmLocalAuth } from '@/app-screens/app/screens/Settings/hooks/use-confirm-local-auth'
import {
  BiometricStatuses,
  LocalAuthSetupRequests,
  localAuthStore,
  PasscodeStatuses,
} from '@/store/modules/local-auth'
import { cn } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

export function LocalAuthMethodMenuItem() {
  const { t } = useTranslation()
  const sheetRef = useRef<BottomSheetRef>(null)
  const { confirm, element: confirmElement } = useConfirmLocalAuth()

  const passcodeStatus = localAuthStore.useLocalAuthStore(state => state.passcodeStatus)
  const biometricStatus = localAuthStore.useLocalAuthStore(state => state.biometricStatus)
  const disablePasscode = localAuthStore.useDisablePasscode()
  const disableBiometric = localAuthStore.useLocalAuthStore(state => state.disableBiometrics)

  const requestSetup = localAuthStore.useLocalAuthStore(state => state.requestSetup)

  const isPasscodeEnabled = passcodeStatus === PasscodeStatuses.Enabled

  const isBiometricsEnrolled = ![
    BiometricStatuses.NotSupported,
    BiometricStatuses.NotEnrolled,
  ].includes(biometricStatus)

  const isBiometricsEnabled = biometricStatus === BiometricStatuses.Enabled

  // Local auth cannot be turned off entirely: the last enabled method stays on.
  const isOnlyPasscodeEnabled = isPasscodeEnabled && !isBiometricsEnabled
  const isOnlyBiometricsEnabled = isBiometricsEnabled && !isPasscodeEnabled

  // Turning a method on is an explicit request, not an unresolved status: the
  // guard routes to setup off `setupRequest`, and the screens clear it.
  // Turning one off weakens the app's protection, so it is confirmed first.
  const handleChangePasscodeStatus = async () => {
    if (!isPasscodeEnabled) {
      requestSetup(LocalAuthSetupRequests.Passcode)
      return
    }

    if (!(await confirm(t('Turn off passcode')))) return

    await disablePasscode()
  }

  const handleChangeBiometricStatus = async () => {
    if (!isBiometricsEnabled) {
      requestSetup(LocalAuthSetupRequests.Biometrics)
      return
    }

    if (!(await confirm(t('Turn off biometrics')))) return

    disableBiometric()
  }

  // Whole messages per state rather than fragments joined with '&': a
  // translator must be able to reorder the pair and change the conjunction.
  const getSubtitle = () => {
    if (isPasscodeEnabled && isBiometricsEnabled) return t('Passcode & Biometric')
    if (isPasscodeEnabled) return t('Passcode')
    if (isBiometricsEnabled) return t('Biometric')
    return t('Not configured')
  }

  return (
    <>
      <SettingsMenuItem
        icon={ShieldCheckIcon}
        iconTone='success'
        title={t('Authentication')}
        subtitle={getSubtitle()}
        onPress={() => sheetRef.current?.present()}
      />

      <BottomSheet ref={sheetRef}>
        <BottomSheet.Content>
          <BottomSheet.Header>
            <BottomSheet.Title className='text-center'>{t('Security Options')}</BottomSheet.Title>
          </BottomSheet.Header>

          <BottomSheet.Body className={cn('mt-6 flex gap-4')}>
            {/* Passcode Option */}
            <View className='bg-surface flex flex-row items-center gap-3 rounded-2xl p-4'>
              <View className='bg-accent-soft size-10 items-center justify-center rounded-xl'>
                <UiLucideIcon as={KeyRoundIcon} size={20} className='text-accent' />
              </View>
              <View className='flex-1'>
                <UiText variant='body-medium' className='text-foreground font-semibold'>
                  {t('Passcode')}
                </UiText>
                <UiText variant='caption2' className='text-muted mt-0.5'>
                  {t('4-digit PIN protection')}
                </UiText>
              </View>
              <Switch
                isSelected={isPasscodeEnabled}
                isDisabled={isOnlyPasscodeEnabled}
                onSelectedChange={() => void handleChangePasscodeStatus()}
              />
            </View>

            {/* Biometric Option */}
            <View className='bg-surface flex flex-row items-center gap-3 rounded-2xl p-4'>
              <View className='bg-success-soft size-10 items-center justify-center rounded-xl'>
                <UiLucideIcon as={FingerprintIcon} size={20} className='text-success' />
              </View>
              <View className='flex-1'>
                <UiText variant='body-medium' className='text-foreground font-semibold'>
                  {t('Biometric')}
                </UiText>
                <UiText variant='caption2' className='text-muted mt-0.5'>
                  {t('Face ID or Touch ID')}
                </UiText>
              </View>
              {isBiometricsEnrolled && (
                <Switch
                  isSelected={isBiometricsEnabled}
                  isDisabled={isOnlyBiometricsEnabled}
                  onSelectedChange={() => void handleChangeBiometricStatus()}
                />
              )}
            </View>
          </BottomSheet.Body>
        </BottomSheet.Content>
      </BottomSheet>

      {confirmElement}
    </>
  )
}
