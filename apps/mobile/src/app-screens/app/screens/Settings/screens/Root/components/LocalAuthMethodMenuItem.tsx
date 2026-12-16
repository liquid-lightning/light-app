import {
  BottomSheet,
  type BottomSheetRef,
  ControlField,
  Description,
  Label,
  ListGroup,
  Separator,
} from 'heroui-native'
import { FingerprintIcon, KeyRoundIcon, ShieldCheckIcon } from 'lucide-react-native'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useConfirmLocalAuth } from '@/app-screens/app/screens/Settings/hooks/use-confirm-local-auth'
import {
  BiometricStatuses,
  LocalAuthSetupRequests,
  localAuthStore,
  PasscodeStatuses,
} from '@/store/modules/local-auth'
import UiControlFieldListItem from '@/ui/UiControlField/list-item'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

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
      <UiListGroupPressableItem onPress={() => void sheetRef.current?.present()}>
        <ListGroup.ItemPrefix>
          <UiLucideIcon as={ShieldCheckIcon} size={20} className='text-success' />
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle>{t('Authentication')}</ListGroup.ItemTitle>
          <ListGroup.ItemDescription>{getSubtitle()}</ListGroup.ItemDescription>
        </ListGroup.ItemContent>
        <ListGroup.ItemSuffix />
      </UiListGroupPressableItem>

      <BottomSheet ref={sheetRef}>
        <BottomSheet.Content>
          <BottomSheet.Header>
            <BottomSheet.Title className='text-center'>{t('Security Options')}</BottomSheet.Title>
          </BottomSheet.Header>

          <BottomSheet.Body className='mt-6'>
            <ListGroup>
              <UiControlFieldListItem
                isSelected={isPasscodeEnabled}
                isDisabled={isOnlyPasscodeEnabled}
                onSelectedChange={() => void handleChangePasscodeStatus()}
              >
                <UiLucideIcon as={KeyRoundIcon} size={20} className='text-accent' />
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
                <UiLucideIcon as={FingerprintIcon} size={20} className='text-success' />
                <View className='flex-1'>
                  <Label>{t('Biometric')}</Label>
                  <Description>{t('Face ID or Touch ID')}</Description>
                </View>
                {isBiometricsEnrolled && <ControlField.Indicator />}
              </UiControlFieldListItem>
            </ListGroup>
          </BottomSheet.Body>
        </BottomSheet.Content>
      </BottomSheet>

      {confirmElement}
    </>
  )
}
