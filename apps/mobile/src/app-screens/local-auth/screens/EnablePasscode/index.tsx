import { useRouter } from 'expo-router'
import { Button, LinkButton } from 'heroui-native'
import { LockKeyholeIcon, ShieldCheckIcon, SmartphoneIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useOpenWalletSession } from '@/common/use-open-wallet-session'
import { BiometricStatuses, localAuthStore } from '@/store/modules/local-auth'
import { cn, useAppPaddings } from '@/theme/utils'
import { UiIconBadge } from '@/ui/UiIconBadge'
import { UiText } from '@/ui/UiText'

import { FeatureList } from '../../components/FeatureList'

export default function EnablePasscode() {
  const { t } = useTranslation()
  const router = useRouter()
  const disablePasscode = localAuthStore.useDisablePasscode()
  const openWalletSession = useOpenWalletSession()
  // Local auth is mandatory: declining the passcode is only possible while
  // biometrics already guard the app.
  const canSkip = localAuthStore.useLocalAuthStore(
    state => state.biometricStatus === BiometricStatuses.Enabled,
  )

  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()

  const onConfirm = () => {
    router.navigate('/(local-auth)/set-passcode')
  }

  // Biometrics stay the method that guards the app. A lock during the setup
  // leaves this the last step before the wallet opens.
  const onSkip = () => {
    void disablePasscode().then(openWalletSession)
  }

  return (
    <View
      style={{
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingLeft: appPaddings.left,
        paddingRight: appPaddings.right,
      }}
      className={cn('bg-background flex flex-1')}
    >
      {/* Header Section */}
      <View className='mt-12 items-center'>
        <UiIconBadge icon={LockKeyholeIcon} tone='accent' size={40} className='mb-6' />

        <UiText variant='headline-medium' className='text-foreground mb-2 text-center'>
          {t('Secure Your App')}
        </UiText>

        <UiText variant='body-medium' className='text-muted max-w-70 text-center'>
          {t('Set up a passcode to protect your data and enable quick access')}
        </UiText>
      </View>

      {/* Features Section */}
      <View className='mt-10'>
        <FeatureList
          features={[
            {
              icon: ShieldCheckIcon,
              title: t('Enhanced Security'),
              description: t(
                'Keep your sensitive information protected with an additional layer of security',
              ),
            },
            {
              icon: SmartphoneIcon,
              title: t('Quick Access'),
              description: t('Unlock the app instantly without entering your full credentials'),
            },
          ]}
        />
      </View>

      {/* Bottom Section */}
      <View className='mt-auto pb-2'>
        <Button size='lg' onPress={onConfirm}>
          {t('Set Up Passcode')}
        </Button>

        {canSkip && (
          <LinkButton onPress={onSkip} className='mt-4'>
            <LinkButton.Label className='text-muted'>{t('Cancel')}</LinkButton.Label>
          </LinkButton>
        )}
      </View>
    </View>
  )
}
