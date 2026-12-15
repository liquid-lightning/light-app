import { Link } from 'expo-router'
import { InfoIcon, LockIcon, NetworkIcon, ScrollTextIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { ScrollView } from 'react-native'
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCSSVariable } from 'uniwind'

import AppContainer from '@/app-screens/app/components/AppContainer'
import { NoiseGradient } from '@/app-screens/app/components/NoiseGradient'
import { SettingsMenuItem } from '@/app-screens/app/components/SettingsMenuItem'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import { Config } from '@/config'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { shareLogs } from '@/core/logging/share'
import { walletSessionStore } from '@/store/modules/wallet-session'
import { useAppPaddings, useBottomBarOffset } from '@/theme/utils'
import { UiText } from '@/ui/UiText'

import { AccountsGroup } from './components/AccountsGroup'
import { AutoLockMenuItem } from './components/AutoLockMenuItem'
import { LangMenuItem } from './components/LangMenuItem'
import { LightningDisplayUnitMenuItem } from './components/LightningDisplayUnitMenuItem'
import { LocalAuthMethodMenuItem } from './components/LocalAuthMethodMenuItem'
import { ThemeMenuItem } from './components/ThemeMenuItem'

const log = logger.child({ module: 'settings' })

export default function SettingsScreen() {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()
  const bottomBarOffset = useBottomBarOffset()

  const accentColor = useCSSVariable('--accent')
  const backgroundColor = useCSSVariable('--background')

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
        <Animated.View entering={FadeInUp.duration(500).springify()} className='mt-4 mb-6'>
          <UiText variant='title-large' className='text-foreground' role='heading'>
            {t('Settings')}
          </UiText>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(400).delay(100).springify()}>
          <SettingsGroup title={t('Wallet')}>
            <SettingsMenuItem
              icon={LockIcon}
              iconTone='warning'
              title={t('Lock wallet')}
              showChevron={false}
              onPress={walletSessionStore.lock}
            />
            <AutoLockMenuItem />
            <Link href='/settings/networks' asChild>
              <SettingsMenuItem icon={NetworkIcon} iconTone='accent' title={t('Networks')} />
            </Link>
            <LocalAuthMethodMenuItem />
          </SettingsGroup>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(400).delay(200).springify()}>
          <SettingsGroup title={t('Preferences')}>
            <LangMenuItem />
            <ThemeMenuItem />
            <LightningDisplayUnitMenuItem />
          </SettingsGroup>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(400).delay(300).springify()}>
          <AccountsGroup />
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(400).delay(400).springify()}>
          <SettingsGroup title={t('Support')}>
            <SettingsMenuItem
              icon={ScrollTextIcon}
              iconTone='muted'
              title={t('Share Diagnostics')}
              subtitle={t('Send recent logs to support')}
              onPress={() => void exportDiagnostics()}
            />
            <SettingsMenuItem
              icon={InfoIcon}
              iconTone='muted'
              title={t('About')}
              subtitle={t('Version {{version}}', { version: Config.RELEASE ?? '0.0.0' })}
              trailingContent={null}
              disabled
            />
          </SettingsGroup>
        </Animated.View>
      </ScrollView>
    </AppContainer>
  )
}
