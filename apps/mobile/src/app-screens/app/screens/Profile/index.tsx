import {
  BellIcon,
  CreditCardIcon,
  HelpCircleIcon,
  InfoIcon,
  CpuIcon,
  KeyRoundIcon,
  LogOutIcon,
  ScrollTextIcon,
  ShieldIcon,
} from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Alert, ScrollView, View } from 'react-native'
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCSSVariable } from 'uniwind'

import AppContainer from '@/app-screens/app/components/AppContainer'
import { NoiseGradient } from '@/app-screens/app/components/NoiseGradient'
import { Config } from '@/config'
import { emitter } from '@/core'
import { runCryptoSmokeTest } from '@/core/crypto/smoke-test'
import { runGpuSmokeTest } from '@/core/gpu/smoke-test'
import { logger } from '@/core/logging'
import { shareLogs } from '@/core/logging/share'
import { authStore } from '@/store/modules/auth'
import { localAuthStore } from '@/store/modules/local-auth'
import { useAppPaddings, useBottomBarOffset } from '@/theme/utils'
import { UiText } from '@/ui/UiText'

import { LangMenuItem } from './components/LangMenuItem'
import { LocalAuthMethodMenuItem } from './components/LocalAuthMethodMenuItem'
import { SettingsGroup } from './components/SettingsGroup'
import { SettingsMenuItem } from './components/SettingsMenuItem'
import { ThemeMenuItem } from './components/ThemeMenuItem'

const log = logger.child({ module: 'profile' })

export default function ProfileScreen() {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()
  const bottomBarOffset = useBottomBarOffset()

  const accentColor = useCSSVariable('--accent')
  const backgroundColor = useCSSVariable('--background')

  const signOut = authStore.useSignOut()
  const resetLocalAuth = localAuthStore.useResetLocalAuth()

  const performLogout = async () => {
    try {
      await signOut()
      // Local auth is per-session: leaving it configured would let the next
      // sign-in inherit the previous user's passcode and unlocked state.
      await resetLocalAuth()
    } catch (error) {
      log.error('Sign out failed', error)

      void emitter.emit('error', { message: t('Could not sign out. Please try again.') })
    }
  }

  const runGpuCheck = async () => {
    const result = await runGpuSmokeTest()

    void emitter.emit(result.ok ? 'success' : 'error', {
      message: result.ok
        ? t('GPU compute OK — {{detail}}', { detail: result.detail })
        : t('GPU check failed — {{detail}}', { detail: result.detail }),
    })
  }

  const runCryptoCheck = () => {
    const result = runCryptoSmokeTest()

    void emitter.emit(result.ok ? 'success' : 'error', {
      message: result.ok
        ? t('Crypto OK — {{detail}}', { detail: result.detail })
        : t('Crypto check failed — {{detail}}', { detail: result.detail }),
    })
  }

  const exportDiagnostics = async () => {
    try {
      const shared = await shareLogs()

      if (!shared) {
        void emitter.emit('info', { message: t('No diagnostics have been recorded yet.') })
      }
    } catch (error) {
      log.error('Sharing diagnostics failed', error)

      void emitter.emit('error', { message: t('Unable to share diagnostics') })
    }
  }

  const logout = () => {
    Alert.alert(
      t('Sign Out'),
      t('Are you sure you want to sign out? All your local data will be deleted.'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Sign Out'),
          style: 'destructive',
          onPress: () => performLogout(),
        },
      ],
    )
  }

  return (
    <AppContainer>
      {/* Ambient background, rendered on the GPU: a diagonal ramp with
          per-pixel grain that breaks up the banding a flat CSS gradient
          shows on wide, low-contrast sweeps. Drawn once, not per frame. */}
      <NoiseGradient
        from={String(accentColor)}
        to={String(backgroundColor)}
        style={{ position: 'absolute', inset: 0 }}
      />

      <ScrollView
        style={{
          paddingTop: insets.top,
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
        }}
        contentContainerStyle={{
          paddingBottom: bottomBarOffset + 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Header */}
        <Animated.View
          entering={FadeInUp.duration(500).springify()}
          className='mt-4 mb-8 items-center'
        >
          {/* Avatar with gradient ring */}
          <View className='mb-4'>
            <View
              style={{
                padding: 3,
                borderRadius: 999,
                experimental_backgroundImage: `linear-gradient(135deg, ${String(accentColor)}90, ${String(accentColor)}30)`,
              }}
            >
              <View className='bg-surface size-20 items-center justify-center rounded-full'>
                <UiText variant='headline-medium' className='text-accent font-bold'>
                  PD
                </UiText>
              </View>
            </View>
          </View>

          <UiText variant='title-large' className='text-foreground'>
            User
          </UiText>
          <UiText variant='body-medium' className='text-muted mt-1'>
            Personal Template
          </UiText>
        </Animated.View>

        {/* Preferences Section */}
        <Animated.View entering={FadeInDown.duration(400).delay(100).springify()}>
          <SettingsGroup title={t('Preferences')}>
            <LangMenuItem />
            <ThemeMenuItem />
          </SettingsGroup>
        </Animated.View>

        {/* Security Section */}
        <Animated.View entering={FadeInDown.duration(400).delay(200).springify()}>
          <SettingsGroup title={t('Security')}>
            <LocalAuthMethodMenuItem />
            <SettingsMenuItem
              icon={ShieldIcon}
              iconColor='#10B981'
              title={t('Privacy')}
              subtitle={t('Data & permissions')}
            />
          </SettingsGroup>
        </Animated.View>

        {/* Account Section */}
        <Animated.View entering={FadeInDown.duration(400).delay(300).springify()}>
          <SettingsGroup title={t('Account')}>
            <SettingsMenuItem
              icon={CreditCardIcon}
              iconColor='#6366F1'
              title={t('Subscription')}
              subtitle={t('Free plan')}
              trailingContent={
                <View className='bg-accent-soft-hover rounded-full px-2 py-0.5'>
                  <UiText variant='caption2' className='text-accent font-semibold'>
                    {t('UPGRADE')}
                  </UiText>
                </View>
              }
            />
            <SettingsMenuItem
              icon={BellIcon}
              iconColor='#F59E0B'
              title={t('Notifications')}
              subtitle={t('Alerts & reminders')}
            />
          </SettingsGroup>
        </Animated.View>

        {/* Support Section */}
        <Animated.View entering={FadeInDown.duration(400).delay(400).springify()}>
          <SettingsGroup title={t('Support')}>
            <SettingsMenuItem
              icon={HelpCircleIcon}
              iconColor='#8B5CF6'
              title={t('Help Center')}
              subtitle={t('FAQs & guides')}
            />
            <SettingsMenuItem
              icon={CpuIcon}
              iconColor='#A855F7'
              title={t('GPU Self-Test')}
              subtitle={t('Run a TypeGPU compute pass')}
              onPress={() => void runGpuCheck()}
            />
            <SettingsMenuItem
              icon={KeyRoundIcon}
              iconColor='#F97316'
              title={t('Crypto Self-Test')}
              subtitle={t('Verify native hashing and RNG')}
              onPress={runCryptoCheck}
            />
            <SettingsMenuItem
              icon={ScrollTextIcon}
              iconColor='#0EA5E9'
              title={t('Share Diagnostics')}
              subtitle={t('Send recent logs to support')}
              onPress={() => void exportDiagnostics()}
            />
            <SettingsMenuItem
              icon={InfoIcon}
              iconColor='#64748B'
              title={t('About')}
              subtitle={t('Version {{version}}', { version: Config.RELEASE ?? '0.0.0' })}
              trailingContent={null}
            />
          </SettingsGroup>
        </Animated.View>

        {/* Logout */}
        <Animated.View entering={FadeInDown.duration(400).delay(500).springify()} className='mt-4'>
          <SettingsMenuItem
            icon={LogOutIcon}
            iconColor='#EF4444'
            title={t('Sign Out')}
            variant='danger'
            showChevron={false}
            onPress={() => logout()}
          />
        </Animated.View>

        {/* Footer */}
        <Animated.View
          entering={FadeInDown.duration(400).delay(600).springify()}
          className='mt-8 items-center opacity-50'
        >
          <UiText variant='caption2' className='text-muted'>
            Lukachi
          </UiText>
          <UiText variant='caption3' className='text-muted mt-1'>
            Lorem yopta chinazes ipsum
          </UiText>
        </Animated.View>
      </ScrollView>
    </AppContainer>
  )
}
