import { Button } from 'heroui-native'
import { type ReactNode, useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState, Linking, StyleSheet, View } from 'react-native'
import { Camera, type PermissionState } from 'react-native-vision-camera'
import {
  type TargetBarcodeFormat,
  useBarcodeScannerOutput,
} from 'react-native-vision-camera-barcode-scanner'

import { logger } from '@/core/logging'
import { cn } from '@/theme/utils'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

const log = logger.child({ module: 'qr-scanner' })

// Stable: the scanner output is rebuilt whenever its formats change.
const BARCODE_FORMATS: TargetBarcodeFormat[] = ['qr-code']

const subscribeToAppState = (onChange: () => void) => {
  const subscription = AppState.addEventListener('change', onChange)
  return () => subscription.remove()
}

const isAppStateActive = () => AppState.currentState === 'active'

type Props = {
  /** The caller's `useCameraPermission()`, so a request it makes shows here. */
  permission: PermissionState
  /** Whether the camera may run; it also pauses while the app is in the background. */
  isActive: boolean
  /**
   * A QR code's text, once per distinct value: the code last reported is
   * ignored until another one is scanned. Remount with a `key` to forget it.
   */
  onScan: (value: string) => void
  /** Drawn over the live preview only, such as a hint; the caller places it. */
  children?: ReactNode
  className?: string
}

/** A QR scanner filling its container, or the camera permission or failure state in its place. */
export function UiQrScanner({ permission, isActive, onScan, children, className }: Props) {
  return (
    <View className={cn('overflow-hidden', className)}>
      {(() => {
        if (permission.hasPermission) {
          return (
            <CameraScanner isActive={isActive} onScan={onScan}>
              {children}
            </CameraScanner>
          )
        }

        if (permission.canRequestPermission) {
          return <CameraAccessRequest requestPermission={permission.requestPermission} />
        }

        return <CameraAccessOff />
      })()}
    </View>
  )
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <View className='flex-1 justify-center px-4'>
      <UiEmpty>{children}</UiEmpty>
    </View>
  )
}

function CameraAccessRequest({
  requestPermission,
}: {
  requestPermission: PermissionState['requestPermission']
}) {
  const { t } = useTranslation()

  const request = () => {
    requestPermission().catch((error: unknown) => {
      log.error('Requesting the camera permission failed', error)
    })
  }

  return (
    <Notice>
      <UiEmptyHeader>
        <UiEmptyTitle>{t('Scan QR codes with the camera')}</UiEmptyTitle>
      </UiEmptyHeader>
      <Button onPress={request}>{t('Allow camera')}</Button>
    </Notice>
  )
}

function CameraAccessOff() {
  const { t } = useTranslation()

  const openSettings = () => {
    Linking.openSettings().catch((error: unknown) => {
      log.error('Opening the settings failed', error)
    })
  }

  return (
    <Notice>
      <UiEmptyHeader>
        <UiEmptyTitle>{t('Camera access is off')}</UiEmptyTitle>
        <UiEmptyDescription>
          {t('Allow camera access in Settings to scan QR codes.')}
        </UiEmptyDescription>
      </UiEmptyHeader>
      <Button onPress={openSettings}>{t('Open Settings')}</Button>
    </Notice>
  )
}

type CameraScannerProps = Pick<Props, 'isActive' | 'onScan' | 'children'>

function CameraScanner({ isActive, onScan, children }: CameraScannerProps) {
  const { t } = useTranslation()
  const isAppActive = useSyncExternalStore(subscribeToAppState, isAppStateActive)
  const [hasFailed, setHasFailed] = useState(false)
  // Frames keep arriving while a code stays in view; each value counts once.
  const lastValue = useRef<string | undefined>(undefined)

  const fail = (error: Error) => {
    log.error('The QR scanner failed', error)
    setHasFailed(true)
  }

  const output = useBarcodeScannerOutput({
    barcodeFormats: BARCODE_FORMATS,
    onBarcodeScanned: barcodes => {
      const value = barcodes.find(barcode => barcode.rawValue)?.rawValue

      // Frames already in flight when the camera pauses are dropped.
      if (!isActive || !value || value === lastValue.current) return

      lastValue.current = value
      onScan(value)
    },
    onError: fail,
  })

  if (hasFailed) {
    return (
      <Notice>
        <UiEmptyHeader>
          <UiEmptyTitle>{t("Couldn't start the camera.")}</UiEmptyTitle>
        </UiEmptyHeader>
      </Notice>
    )
  }

  return (
    <View className='flex-1'>
      <Camera
        style={StyleSheet.absoluteFill}
        isActive={isActive && isAppActive}
        device='back'
        outputs={[output]}
        onError={fail}
      />
      {children}
    </View>
  )
}
