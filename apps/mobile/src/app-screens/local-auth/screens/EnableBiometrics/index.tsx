import { AuthenticationType } from 'expo-local-authentication'
import { Button } from 'heroui-native'
import { FingerprintIcon, ScanFaceIcon, SparklesIcon, ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { emitter } from '@/core'
import type { TranslationKey } from '@/core/localization/resources'
import { logger } from '@/core/logging'
import { localAuthStore } from '@/store/modules/local-auth'
import { cn, useAppPaddings } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'enable-biometrics' })

type BiometricConfig = {
  icon: typeof FingerprintIcon
  title: TranslationKey
  description: TranslationKey
  buttonText: TranslationKey
}

// `title`, `description` and `buttonText` hold source keys, not translated
// strings: this map is built once at module scope, so translating here would
// pin the copy to whichever locale was active on first import.
const BIOMETRIC_CONFIG: Record<AuthenticationType, BiometricConfig> = {
  [AuthenticationType.FINGERPRINT]: {
    icon: FingerprintIcon,
    title: 'Enable Touch ID',
    description: 'Use your fingerprint for quick and secure access to your app',
    buttonText: 'Enable Touch ID',
  },
  [AuthenticationType.FACIAL_RECOGNITION]: {
    icon: ScanFaceIcon,
    title: 'Enable Face ID',
    description: 'Use facial recognition for quick and secure access to your app',
    buttonText: 'Enable Face ID',
  },
  [AuthenticationType.IRIS]: {
    icon: ScanFaceIcon,
    title: 'Enable Iris Scan',
    description: 'Use iris recognition for quick and secure access to your app',
    buttonText: 'Enable Iris Scan',
  },
}

type FeatureItemProps = {
  icon: typeof SparklesIcon
  title: string
  description: string
}

function FeatureItem({ icon, title, description }: FeatureItemProps) {
  return (
    <View className='bg-surface flex-row items-start gap-4 rounded-2xl p-4'>
      <View className='bg-accent/10 rounded-xl p-3'>
        <UiLucideIcon as={icon} className='text-accent' size={22} />
      </View>
      <View className='flex-1 gap-1'>
        <UiText variant='label-large' className='text-foreground'>
          {title}
        </UiText>
        <UiText variant='body-small' className='text-muted'>
          {description}
        </UiText>
      </View>
    </View>
  )
}

export default function EnableBiometrics() {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()

  const biometricTypes = localAuthStore.useLocalAuthStore(state => state.biometricAuthTypes)
  const enableBiometrics = localAuthStore.useEnableBiometrics()
  const switchToPasscodeSetup = localAuthStore.useLocalAuthStore(
    state => state.switchToPasscodeSetup,
  )
  const skipBiometricsSetup = localAuthStore.useSkipBiometricsSetup()

  const biometricType = biometricTypes[0] ?? AuthenticationType.FINGERPRINT
  const config = BIOMETRIC_CONFIG[biometricType]

  const tryToEnableBiometrics = async () => {
    try {
      await enableBiometrics()
    } catch (error) {
      log.error('Enabling biometrics failed', error)

      void emitter.emit('error', {
        message: t('Could not enable biometric authentication. Please try again.'),
      })
    }
  }

  const choosePasscodeInstead = () => {
    switchToPasscodeSetup()
  }

  const skipLocalAuthSetup = () => {
    void skipBiometricsSetup()
  }

  const BiometricIcon = config.icon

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
        <View className='bg-accent/10 mb-6 rounded-3xl p-5'>
          <UiLucideIcon as={BiometricIcon} className='text-accent' size={40} />
        </View>

        <UiText variant='headline-medium' className='text-foreground mb-2 text-center'>
          {t(config.title)}
        </UiText>

        <UiText variant='body-medium' className='text-muted max-w-70 text-center'>
          {t(config.description)}
        </UiText>
      </View>

      {/* Features Section */}
      <View className='mt-10 gap-3'>
        <FeatureItem
          icon={ZapIcon}
          title={t('Instant Access')}
          description={t('Skip the passcode and unlock your app in a fraction of a second')}
        />

        <FeatureItem
          icon={SparklesIcon}
          title={t('Seamless Experience')}
          description={t('Authenticate sensitive actions without interrupting your flow')}
        />
      </View>

      {/* Bottom Section */}
      <View className='mt-auto pb-2'>
        <Button size='lg' onPress={tryToEnableBiometrics}>
          {t(config.buttonText)}
        </Button>

        <Pressable onPress={choosePasscodeInstead} className='mt-4 py-2'>
          <UiText variant='button-small' className='text-accent text-center'>
            {t('Use a passcode instead')}
          </UiText>
        </Pressable>

        <Pressable onPress={skipLocalAuthSetup} className='mt-1 py-2'>
          <UiText variant='button-small' className='text-muted text-center'>
            {t('Skip for now')}
          </UiText>
        </Pressable>
      </View>
    </View>
  )
}
