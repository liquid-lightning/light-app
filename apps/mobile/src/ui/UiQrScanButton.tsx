import { Button, CloseButton } from 'heroui-native'
import { ScanLineIcon } from 'lucide-react-native'
import { useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState, Linking, Modal, StyleSheet, View } from 'react-native'
import { Camera, useCameraPermission } from 'react-native-vision-camera'
import {
  type TargetBarcodeFormat,
  useBarcodeScannerOutput,
} from 'react-native-vision-camera-barcode-scanner'

import { logger } from '@/core/logging'
import { useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'qr-scanner' })

// Stable: the scanner output is rebuilt whenever its formats change.
const BARCODE_FORMATS: TargetBarcodeFormat[] = ['qr-code']

const subscribeToAppState = (onChange: () => void) => {
  const subscription = AppState.addEventListener('change', onChange)
  return () => subscription.remove()
}

const isAppStateActive = () => AppState.currentState === 'active'

type Props = {
  isDisabled: boolean
  /** The first QR code's text; the scanner has closed by then. */
  onScan: (value: string) => void
}

/** A button opening a full-screen QR scanner, asking for the camera first when it can. */
export function UiQrScanButton({ isDisabled, onScan }: Props) {
  const { t } = useTranslation()
  const permission = useCameraPermission()
  const [isOpen, setIsOpen] = useState(false)

  const open = async () => {
    if (permission.canRequestPermission) {
      try {
        await permission.requestPermission()
      } catch (error) {
        log.error('Requesting the camera permission failed', error)
      }
    }

    setIsOpen(true)
  }

  const close = () => setIsOpen(false)

  const scan = (value: string) => {
    setIsOpen(false)
    onScan(value)
  }

  return (
    <>
      <Button
        variant='ghost'
        size='sm'
        isIconOnly
        isDisabled={isDisabled}
        accessibilityLabel={t('Scan QR code')}
        onPress={() => void open()}
      >
        <UiLucideIcon as={ScanLineIcon} size={20} className='text-foreground' />
      </Button>
      <Modal
        visible={isOpen}
        animationType='slide'
        presentationStyle='fullScreen'
        onRequestClose={close}
      >
        {/* Unmounted on close, so the camera stops with the modal. */}
        {isOpen && (
          <ScannerView hasPermission={permission.hasPermission} onClose={close} onScan={scan} />
        )}
      </Modal>
    </>
  )
}

type ViewProps = {
  hasPermission: boolean
  onClose: () => void
  onScan: (value: string) => void
}

function ScannerView({ hasPermission, onClose, onScan }: ViewProps) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()

  return (
    <View className='bg-background flex-1'>
      {(() => {
        if (!hasPermission) return <CameraAccessOff />

        return <CameraScanner onScan={onScan} />
      })()}
      <View
        className='absolute inset-x-0 top-0 flex-row items-center justify-between'
        style={{
          paddingTop: appPaddings.top + 8,
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
        }}
      >
        <UiText variant='title-medium'>{t('Scan QR code')}</UiText>
        <CloseButton accessibilityLabel={t('Close')} onPress={onClose} />
      </View>
    </View>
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
    <View className='flex-1 justify-center px-4'>
      <UiEmpty>
        <UiEmptyHeader>
          <UiEmptyTitle>{t('Camera access is off')}</UiEmptyTitle>
          <UiEmptyDescription>
            {t('Allow camera access in Settings to scan QR codes.')}
          </UiEmptyDescription>
        </UiEmptyHeader>
        <Button onPress={openSettings}>{t('Open Settings')}</Button>
      </UiEmpty>
    </View>
  )
}

function CameraScanner({ onScan }: { onScan: (value: string) => void }) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  // The camera runs only while the app is in the foreground.
  const isAppActive = useSyncExternalStore(subscribeToAppState, isAppStateActive)
  const [hasFailed, setHasFailed] = useState(false)
  // Frames keep arriving until the modal closes; only the first code counts.
  const hasScanned = useRef(false)

  const fail = (error: Error) => {
    log.error('The QR scanner failed', error)
    setHasFailed(true)
  }

  const output = useBarcodeScannerOutput({
    barcodeFormats: BARCODE_FORMATS,
    onBarcodeScanned: barcodes => {
      const value = barcodes.find(barcode => barcode.rawValue)?.rawValue

      if (!value || hasScanned.current) return

      hasScanned.current = true
      onScan(value)
    },
    onError: fail,
  })

  if (hasFailed) {
    return (
      <View className='flex-1 justify-center px-4'>
        <UiEmpty>
          <UiEmptyHeader>
            <UiEmptyTitle>{t("Couldn't start the camera.")}</UiEmptyTitle>
          </UiEmptyHeader>
        </UiEmpty>
      </View>
    )
  }

  return (
    <View className='flex-1'>
      <Camera
        style={StyleSheet.absoluteFill}
        isActive={isAppActive}
        device='back'
        outputs={[output]}
        onError={fail}
      />
      <View
        className='absolute inset-x-0 bottom-0 items-center'
        style={{ paddingBottom: appPaddings.bottom + 24, paddingHorizontal: appPaddings.left }}
      >
        <UiText variant='body-medium' className='text-center'>
          {t('Point the camera at a QR code.')}
        </UiText>
      </View>
    </View>
  )
}
