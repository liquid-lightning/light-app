import { ControlField, Description, Label, ListGroup, Separator } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useConfirmLocalAuth } from '@/app-screens/app/hooks/use-confirm-local-auth'
import { useBiometricMethod } from '@/common/LocalAuthForm/use-biometric-method'
import {
  BiometricStatuses,
  LocalAuthSetupRequests,
  localAuthStore,
  PasscodeStatuses,
} from '@/store/modules/local-auth'
import UiBottomSheetControlled from '@/ui/UiBottomSheet/controlled'
import UiControlFieldListItem from '@/ui/UiControlField/list-item'
import UiListGroupValueItem from '@/ui/UiListGroup/value-item'

export function LocalAuthMethodMenuItem() {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const { label: biometricName } = useBiometricMethod()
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

  // Whole messages per state rather than fragments joined with a comma: a
  // translator must be able to reorder the pair.
  const getSubtitle = () => {
    if (isPasscodeEnabled && isBiometricsEnabled) {
      return t('Passcode, {{biometric}}', { biometric: biometricName })
    }
    if (isPasscodeEnabled) return t('Passcode')
    if (isBiometricsEnabled) return biometricName
    return t('Not configured')
  }

  return (
    <>
      <UiListGroupValueItem
        title={t('Authentication')}
        value={getSubtitle()}
        onPress={() => setIsOpen(true)}
      />

      <UiBottomSheetControlled isOpen={isOpen} onOpenChange={setIsOpen} title={t('Authentication')}>
        <ListGroup variant='secondary'>
          <UiControlFieldListItem
            isSelected={isPasscodeEnabled}
            isDisabled={isOnlyPasscodeEnabled}
            onSelectedChange={() => void handleChangePasscodeStatus()}
          >
            <View className='flex-1'>
              <Label>{t('Passcode')}</Label>
              <Description>{t('4-digit PIN protection')}</Description>
            </View>
            <ControlField.Indicator />
          </UiControlFieldListItem>
          <Separator />
          {/* Without an enrolled biometric there is nothing to switch on. */}
          <UiControlFieldListItem
            isSelected={isBiometricsEnabled}
            isDisabled={!isBiometricsEnrolled || isOnlyBiometricsEnabled}
            onSelectedChange={() => void handleChangeBiometricStatus()}
          >
            <View className='flex-1'>
              <Label>{biometricName}</Label>
              {!isBiometricsEnrolled && <Description>{t('Not set up on this phone')}</Description>}
            </View>
            {isBiometricsEnrolled && <ControlField.Indicator />}
          </UiControlFieldListItem>
        </ListGroup>
      </UiBottomSheetControlled>

      {confirmElement}
    </>
  )
}
