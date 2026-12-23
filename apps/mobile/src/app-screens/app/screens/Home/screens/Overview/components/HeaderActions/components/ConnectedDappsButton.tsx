import { Link, router, Stack } from 'expo-router'
import { Button, Chip } from 'heroui-native'
import { PlugIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useWalletSelection } from '@/api/modules/wallet'
import { useConnectedDappCount } from '@/common/ConnectedDapps'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

/** Opens the selected account's connected dapps, counted on a badge, as a native header item (iOS). */
export function useNativeConnectedDappsButton() {
  const { t } = useTranslation()
  const { accountGroup } = useWalletSelection()
  const count = useConnectedDappCount(accountGroup.id)

  return (
    <Stack.Toolbar.Button
      // A plug, as on Android: an app plugged into the wallet.
      icon='powerplug'
      accessibilityLabel={t('Connected dapps')}
      onPress={() => router.push('/dapps')}
    >
      {/* Shown only where iOS lists the item by name: its overflow menu. */}
      <Stack.Toolbar.Label>{t('Connected dapps')}</Stack.Toolbar.Label>
      {count > 0 && <Stack.Toolbar.Badge>{String(count)}</Stack.Toolbar.Badge>}
    </Stack.Toolbar.Button>
  )
}

/** Opens the selected account's connected dapps, counted on a badge, drawn by the app (Android). */
export function ConnectedDappsButton() {
  const { t } = useTranslation()
  const { accountGroup } = useWalletSelection()
  const count = useConnectedDappCount(accountGroup.id)

  return (
    <Link href='/dapps' asChild>
      <Button
        variant='ghost'
        size='sm'
        isIconOnly
        accessibilityLabel={t('Connected dapps')}
        accessibilityValue={count > 0 ? { text: String(count) } : undefined}
      >
        <UiLucideIcon as={PlugIcon} size={20} className='text-foreground' />
        {count > 0 && (
          <Chip size='sm' className='absolute -top-1 -right-1'>
            {String(count)}
          </Chip>
        )}
      </Button>
    </Link>
  )
}
