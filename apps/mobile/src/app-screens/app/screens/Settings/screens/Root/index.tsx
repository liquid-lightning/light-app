import { Button, ListGroup, Separator } from 'heroui-native'
import { LockIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated'

import { Config } from '@/config'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { shareLogs } from '@/core/logging/share'
import { walletSessionStore } from '@/store/modules/wallet-session'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupValueItem from '@/ui/UiListGroup/value-item'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

import { AccountsCard } from './components/AccountsCard'
import { AutoLockMenuItem } from './components/AutoLockMenuItem'
import { AvatarStyleMenuItem } from './components/AvatarStyleMenuItem'
import { DisplayUnitMenuItem } from './components/DisplayUnitMenuItem'
import { LangMenuItem } from './components/LangMenuItem'
import { LocalAuthMethodMenuItem } from './components/LocalAuthMethodMenuItem'
import { NetworksMenuItem } from './components/NetworksMenuItem'
import { ThemeMenuItem } from './components/ThemeMenuItem'

const log = logger.child({ module: 'settings' })

/** The current account and the way to the others, then what the whole app is set to. */
export default function SettingsScreen() {
  const { t } = useTranslation()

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
    <UiPage showsVerticalScrollIndicator={false}>
      <Animated.View
        entering={FadeInUp.duration(500).springify()}
        className='flex-row items-center justify-between gap-3'
      >
        <UiText variant='headline-medium' className='font-display' role='heading'>
          {t('Settings')}
        </UiText>
        <Button
          variant='tertiary'
          size='sm'
          accessibilityLabel={t('Lock wallet')}
          onPress={walletSessionStore.lock}
        >
          <UiLucideIcon as={LockIcon} size={16} className='text-foreground' />
          <Button.Label>{t('Lock')}</Button.Label>
        </Button>
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(400).delay(100).springify()}>
        <AccountsCard />
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(400).delay(200).springify()}>
        <ListGroup>
          <LocalAuthMethodMenuItem />
          <Separator />
          <AutoLockMenuItem />
        </ListGroup>
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(400).delay(300).springify()}>
        <ListGroup>
          <LangMenuItem />
          <Separator />
          <ThemeMenuItem />
          <Separator />
          <AvatarStyleMenuItem />
          <Separator />
          <DisplayUnitMenuItem />
          <Separator />
          <NetworksMenuItem />
        </ListGroup>
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(400).delay(400).springify()} className='gap-4'>
        <ListGroup>
          <UiListGroupValueItem
            title={t('Share diagnostics')}
            onPress={() => void exportDiagnostics()}
          />
        </ListGroup>
        <UiText variant='body-small' className='text-muted text-center'>
          {t('Version {{version}}', { version: Config.RELEASE ?? '0.0.0' })}
        </UiText>
      </Animated.View>
    </UiPage>
  )
}
