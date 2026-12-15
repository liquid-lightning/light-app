import { Link, router, Stack } from 'expo-router'
import { Button } from 'heroui-native'
import { ScanQrCodeIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

/** Opens the WalletConnect scanner, as a native header item (iOS). */
export function useNativeScanButton() {
  const { t } = useTranslation()

  return (
    <Stack.Toolbar.Button
      icon='qrcode.viewfinder'
      accessibilityLabel={t('Scan')}
      onPress={() => router.push('/connect-dapp')}
    >
      {/* Shown only where iOS lists the item by name: its overflow menu. */}
      <Stack.Toolbar.Label>{t('Scan')}</Stack.Toolbar.Label>
    </Stack.Toolbar.Button>
  )
}

/** Opens the WalletConnect scanner, drawn by the app (Android). */
export function ScanButton() {
  const { t } = useTranslation()

  return (
    <Link href='/connect-dapp' asChild>
      <Button variant='ghost' size='sm' isIconOnly accessibilityLabel={t('Scan')}>
        <UiLucideIcon as={ScanQrCodeIcon} size={20} className='text-foreground' />
      </Button>
    </Link>
  )
}
