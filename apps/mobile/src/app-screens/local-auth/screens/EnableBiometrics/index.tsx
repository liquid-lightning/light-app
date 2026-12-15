import { AuthenticationType } from 'expo-local-authentication'
import { Button, LinkButton } from 'heroui-native'
import { FingerprintIcon, ScanFaceIcon, SparklesIcon, ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useOpenWalletSession } from '@/common/use-open-wallet-session'
import { emitter } from '@/core'
import type { TranslationKey } from '@/core/localization/resources'
import { logger } from '@/core/logging'
import { localAuthStore } from '@/store/modules/local-auth'
import { cn, useAppPaddings } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiIconBadge } from '@/ui/UiIconBadge'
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
  const openWalletSession = useOpenWalletSession()
  // Set only when Profile asked for biometrics: another method already guards
  // the app then, so declining is safe. On first run it is the only method on
  // offer, and the one alternative is a passcode.
  const isRequestedFromSettings = localAuthStore.useLocalAuthStore(
    state => state.setupRequest !== null,
  )

  const biometricType = biometricTypes[0] ?? AuthenticationType.FINGERPRINT
  const config = BIOMETRIC_CONFIG[biometricType]

  const tryToEnableBiometrics = async () => {
    try {
      if (await enableBiometrics()) openWalletSession()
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

  // The method already in place stays the one that guards the app. A lock
  // during the setup leaves this the last step before the wallet opens.
  const cancelBiometricsSetup = () => {
    skipBiometricsSetup()
    openWalletSession()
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
        <UiIconBadge icon={config.icon} tone='accent' size={40} className='mb-6' />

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

        {(() => {
          if (isRequestedFromSettings) {
            return (
              <LinkButton onPress={cancelBiometricsSetup} className='mt-4'>
                <LinkButton.Label className='text-muted'>{t('Cancel')}</LinkButton.Label>
              </LinkButton>
            )
          }

          return (
            <LinkButton onPress={choosePasscodeInstead} className='mt-4'>
              <LinkButton.Label className='text-accent'>
                {t('Use a passcode instead')}
              </LinkButton.Label>
            </LinkButton>
          )
        })()}
      </View>
    </View>
  )
}
