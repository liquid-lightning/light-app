import { Link } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { InfoIcon, LockIcon, NetworkIcon, ScrollTextIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { ScrollView } from 'react-native'
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated'

import AppContainer from '@/app-screens/app/components/AppContainer'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import { Config } from '@/config'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { shareLogs } from '@/core/logging/share'
import { walletSessionStore } from '@/store/modules/wallet-session'
import { useAppPaddings } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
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
  const appPaddings = useAppPaddings()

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
      <ScrollView
        style={{
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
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
            <ListGroup.Item accessibilityRole='button' onPress={walletSessionStore.lock}>
              <ListGroup.ItemPrefix>
                <UiLucideIcon as={LockIcon} size={20} className='text-warning' />
              </ListGroup.ItemPrefix>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Lock wallet')}</ListGroup.ItemTitle>
              </ListGroup.ItemContent>
            </ListGroup.Item>
            <Separator />
            <AutoLockMenuItem />
            <Separator />
            <Link href='/settings/networks' asChild>
              <ListGroup.Item>
                <ListGroup.ItemPrefix>
                  <UiLucideIcon as={NetworkIcon} size={20} className='text-accent' />
                </ListGroup.ItemPrefix>
                <ListGroup.ItemContent>
                  <ListGroup.ItemTitle>{t('Networks')}</ListGroup.ItemTitle>
                </ListGroup.ItemContent>
                <ListGroup.ItemSuffix />
              </ListGroup.Item>
            </Link>
            <Separator />
            <LocalAuthMethodMenuItem />
          </SettingsGroup>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(400).delay(200).springify()}>
          <SettingsGroup title={t('Preferences')}>
            <LangMenuItem />
            <Separator />
            <ThemeMenuItem />
            {/* Leads with its own separator: it shows only once Lightning is on. */}
            <LightningDisplayUnitMenuItem />
          </SettingsGroup>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(400).delay(300).springify()}>
          <AccountsGroup />
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(400).delay(400).springify()}>
          <SettingsGroup title={t('Support')}>
            <ListGroup.Item accessibilityRole='button' onPress={() => void exportDiagnostics()}>
              <ListGroup.ItemPrefix>
                <UiLucideIcon as={ScrollTextIcon} size={20} className='text-muted' />
              </ListGroup.ItemPrefix>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Share Diagnostics')}</ListGroup.ItemTitle>
                <ListGroup.ItemDescription>
                  {t('Send recent logs to support')}
                </ListGroup.ItemDescription>
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </ListGroup.Item>
            <Separator />
            <ListGroup.Item disabled>
              <ListGroup.ItemPrefix>
                <UiLucideIcon as={InfoIcon} size={20} className='text-muted' />
              </ListGroup.ItemPrefix>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('About')}</ListGroup.ItemTitle>
                <ListGroup.ItemDescription>
                  {t('Version {{version}}', { version: Config.RELEASE ?? '0.0.0' })}
                </ListGroup.ItemDescription>
              </ListGroup.ItemContent>
            </ListGroup.Item>
          </SettingsGroup>
        </Animated.View>
      </ScrollView>
    </AppContainer>
  )
}
