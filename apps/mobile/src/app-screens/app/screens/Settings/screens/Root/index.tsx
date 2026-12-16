import { Link } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { InfoIcon, LockIcon, NetworkIcon, ScrollTextIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated'

import { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import { Config } from '@/config'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { shareLogs } from '@/core/logging/share'
import { walletSessionStore } from '@/store/modules/wallet-session'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import UiListGroupSection from '@/ui/UiListGroup/section'
import { UiPage } from '@/ui/UiPage'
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
  // The display unit matters only once the account has Lightning on a network.
  const lightningScopedChains = useLightningChains()
    .filter(chain => chain.isEnabled)
    .map(chain => chain.scopedChain)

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
    <UiPage contentInsetAdjustmentBehavior='never' showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInUp.duration(500).springify()}>
        <UiText variant='title-large' className='text-foreground' role='heading'>
          {t('Settings')}
        </UiText>
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(400).delay(100).springify()}>
        <UiListGroupSection title={t('Wallet')}>
          <UiListGroupPressableItem onPress={walletSessionStore.lock}>
            <ListGroup.ItemPrefix>
              <UiLucideIcon as={LockIcon} size={20} className='text-warning' />
            </ListGroup.ItemPrefix>
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle>{t('Lock wallet')}</ListGroup.ItemTitle>
            </ListGroup.ItemContent>
          </UiListGroupPressableItem>
          <Separator />
          <AutoLockMenuItem />
          <Separator />
          <Link href='/settings/networks' asChild>
            <UiListGroupPressableItem>
              <ListGroup.ItemPrefix>
                <UiLucideIcon as={NetworkIcon} size={20} className='text-accent' />
              </ListGroup.ItemPrefix>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Networks')}</ListGroup.ItemTitle>
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </UiListGroupPressableItem>
          </Link>
          <Separator />
          <LocalAuthMethodMenuItem />
        </UiListGroupSection>
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(400).delay(200).springify()}>
        <UiListGroupSection title={t('Preferences')}>
          <LangMenuItem />
          <Separator />
          <ThemeMenuItem />
          {lightningScopedChains.length > 0 && (
            <>
              <Separator />
              <LightningDisplayUnitMenuItem scopedChains={lightningScopedChains} />
            </>
          )}
        </UiListGroupSection>
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(400).delay(300).springify()}>
        <AccountsGroup />
      </Animated.View>

      <Animated.View entering={FadeInDown.duration(400).delay(400).springify()}>
        <UiListGroupSection title={t('Support')}>
          <UiListGroupPressableItem onPress={() => void exportDiagnostics()}>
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
          </UiListGroupPressableItem>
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
        </UiListGroupSection>
      </Animated.View>
    </UiPage>
  )
}
