import { Link, router, Stack } from 'expo-router'
import { Button } from 'heroui-native'
import { ScanQrCodeIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useCameraPermission } from 'react-native-vision-camera'

import { logger } from '@/core/logging'
import { walletConnectStore } from '@/store/modules/walletconnect'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

const log = logger.child({ module: 'scan-button' })

/**
 * Readies the scanner as it opens: the camera is the way in, so it is asked
 * for as the user opens the scanner, and the last finished pairing is
 * forgotten so the scanner can open again.
 */
function useOpenScanner() {
  const { canRequestPermission, requestPermission } = useCameraPermission()

  return () => {
    walletConnectStore.forgetPairing()

    if (!canRequestPermission) return

    requestPermission().catch((error: unknown) => {
      log.error('Requesting the camera permission failed', error)
    })
  }
}

/** Opens the WalletConnect scanner, as a native header item (iOS). */
export function useNativeScanButton() {
  const { t } = useTranslation()
  const openScanner = useOpenScanner()

  return (
    <Stack.Toolbar.Button
      icon='qrcode.viewfinder'
      accessibilityLabel={t('Scan')}
      onPress={() => {
        openScanner()
        router.push('/connect-dapp')
      }}
    >
      {/* Shown only where iOS lists the item by name: its overflow menu. */}
      <Stack.Toolbar.Label>{t('Scan')}</Stack.Toolbar.Label>
    </Stack.Toolbar.Button>
  )
}

/** Opens the WalletConnect scanner, drawn by the app (Android). */
export function ScanButton() {
  const { t } = useTranslation()
  const openScanner = useOpenScanner()

  return (
    <Link href='/connect-dapp' asChild onPress={openScanner}>
      <Button variant='ghost' size='sm' isIconOnly accessibilityLabel={t('Scan')}>
        <UiLucideIcon as={ScanQrCodeIcon} size={20} className='text-foreground' />
      </Button>
    </Link>
  )
}
