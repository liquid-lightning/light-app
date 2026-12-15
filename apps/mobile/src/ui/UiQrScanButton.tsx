import { Button, CloseButton } from 'heroui-native'
import { ScanLineIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal, View } from 'react-native'
import { useCameraPermission } from 'react-native-vision-camera'

import { logger } from '@/core/logging'
import { useAppPaddings } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiQrScanner } from '@/ui/UiQrScanner'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'qr-scanner' })

type Props = {
  isDisabled: boolean
  /** The first QR code's text; the scanner has closed by then. */
  onScan: (value: string) => void
}

/** A button opening a full-screen QR scanner, asking for the camera first when it can. */
export function UiQrScanButton({ isDisabled, onScan }: Props) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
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
          <View className='bg-background flex-1'>
            <UiQrScanner permission={permission} isActive onScan={scan} className='flex-1'>
              <View
                className='absolute inset-x-0 bottom-0 items-center'
                style={{
                  paddingBottom: appPaddings.bottom + 24,
                  paddingHorizontal: appPaddings.left,
                }}
              >
                <UiText variant='body-medium' className='text-center'>
                  {t('Point the camera at a QR code.')}
                </UiText>
              </View>
            </UiQrScanner>
            <View
              className='absolute inset-x-0 top-0 flex-row items-center justify-between'
              style={{
                paddingTop: appPaddings.top + 8,
                paddingLeft: appPaddings.left,
                paddingRight: appPaddings.right,
              }}
            >
              <UiText variant='title-medium'>{t('Scan QR code')}</UiText>
              <CloseButton accessibilityLabel={t('Close')} onPress={close} />
            </View>
          </View>
        )}
      </Modal>
    </>
  )
}
