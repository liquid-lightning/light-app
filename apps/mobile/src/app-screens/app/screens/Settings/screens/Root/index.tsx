import { Link } from 'expo-router'
import {
  CpuIcon,
  InfoIcon,
  KeyRoundIcon,
  LockIcon,
  NetworkIcon,
  ScrollTextIcon,
  WalletIcon,
} from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { ScrollView } from 'react-native'
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCSSVariable } from 'uniwind'

import AppContainer from '@/app-screens/app/components/AppContainer'
import { NoiseGradient } from '@/app-screens/app/components/NoiseGradient'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import { SettingsMenuItem } from '@/app-screens/app/screens/Settings/components/SettingsMenuItem'
import { Config } from '@/config'
import { emitter } from '@/core'
import { runCryptoSmokeTest } from '@/core/crypto/smoke-test'
import { runGpuSmokeTest } from '@/core/gpu/smoke-test'
import { runLiquidNativeSmokeTest } from '@/core/liquid-native/smoke-test'
import { logger } from '@/core/logging'
import { shareLogs } from '@/core/logging/share'
import { walletSessionStore } from '@/store/modules/wallet-session'
import { useAppPaddings, useBottomBarOffset } from '@/theme/utils'
import { UiText } from '@/ui/UiText'

import { AccountsGroup } from './components/AccountsGroup'
import { AutoLockMenuItem } from './components/AutoLockMenuItem'
import { LangMenuItem } from './components/LangMenuItem'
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

  const runWalletCoreCheck = async () => {
    void emitter.emit('info', {
      message: t('Wallet core self-test started; the testnet scan can take a minute or two.'),
    })

    const result = await runLiquidNativeSmokeTest()

    void emitter.emit(result.ok ? 'success' : 'error', {
      message: result.ok
        ? t('Wallet core OK — {{detail}}', { detail: result.detail })
        : t('Wallet core check failed — {{detail}}', { detail: result.detail }),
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
          </SettingsGroup>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(400).delay(300).springify()}>
          <AccountsGroup />
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(400).delay(400).springify()}>
          <SettingsGroup title={t('Support')}>
            {/* Self-tests are developer diagnostics, not product features. */}
            {__DEV__ && (
              <>
                <SettingsMenuItem
                  icon={CpuIcon}
                  iconTone='muted'
                  title={t('GPU Self-Test')}
                  subtitle={t('Run a TypeGPU compute pass')}
                  onPress={() => void runGpuCheck()}
                />
                <SettingsMenuItem
                  icon={KeyRoundIcon}
                  iconTone='muted'
                  title={t('Crypto Self-Test')}
                  subtitle={t('Verify native hashing and RNG')}
                  onPress={runCryptoCheck}
                />
                <SettingsMenuItem
                  icon={WalletIcon}
                  iconTone='muted'
                  title={t('Wallet Core Self-Test')}
                  subtitle={t('Derive, sign and scan Liquid testnet natively')}
                  onPress={() => void runWalletCoreCheck()}
                />
              </>
            )}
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
