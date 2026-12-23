import { Button, SkeletonGroup } from 'heroui-native'
import { CopyIcon, ShareIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Share, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'

import { AddressText } from '@/common/AddressText'
import { useCopyToClipboard } from '@/common/use-copy-to-clipboard'
import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'

const log = logger.child({ module: 'qr-share-panel' })

const QR_SIZE = 220
// Scanners need dark modules on a light quiet zone, whatever the app's theme.
const QR_COLOR = '#000000'
const QR_BACKGROUND = '#ffffff'
const QR_QUIET_ZONE = 16
const QR_RADIUS = 28

type Props = {
  /** What is shown, copied and shared. */
  value: string
  /** What the QR code encodes, when it differs (an invoice's denser uppercased form). */
  qrValue?: string
  /** The QR code's accessibility label. */
  qrLabel: string
  copiedMessage: string
  shareFailedMessage: string
  /**
   * A long request (an invoice): nobody reads its text, so it is not shown, and the
   * QR code has the lowest error correction, which keeps it scannable.
   */
  isLong?: boolean
}

/** Something to pay or send to: its QR code, its text, and ways to pass it on. */
export function QrSharePanel({
  value,
  qrValue = value,
  qrLabel,
  copiedMessage,
  shareFailedMessage,
  isLong = false,
}: Props) {
  const { t } = useTranslation()
  const copy = useCopyToClipboard()

  const share = async () => {
    try {
      await Share.share({ message: value })
    } catch (error) {
      log.error('Sharing failed', error)
      void emitter.emit('error', { message: shareFailedMessage })
    }
  }

  return (
    <View className='gap-4'>
      <View
        className='self-center overflow-hidden'
        style={{ borderRadius: QR_RADIUS }}
        accessible
        accessibilityRole='image'
        accessibilityLabel={qrLabel}
      >
        <QRCode
          value={qrValue}
          size={QR_SIZE}
          color={QR_COLOR}
          backgroundColor={QR_BACKGROUND}
          quietZone={QR_QUIET_ZONE}
          ecl={isLong ? 'L' : 'M'}
        />
      </View>

      {!isLong && <AddressText address={value} className='px-4 text-center' />}

      <View className='flex-row gap-3'>
        <Button
          variant='tertiary'
          className='flex-1'
          onPress={() => void copy(value, copiedMessage)}
        >
          <UiLucideIcon as={CopyIcon} size={16} className='text-foreground' />
          <Button.Label>{t('Copy')}</Button.Label>
        </Button>
        <Button variant='tertiary' className='flex-1' onPress={() => void share()}>
          <UiLucideIcon as={ShareIcon} size={16} className='text-foreground' />
          <Button.Label>{t('Share')}</Button.Label>
        </Button>
      </View>
    </View>
  )
}

const QR_SIDE = QR_SIZE + 2 * QR_QUIET_ZONE

/** The panel of an address still being read: its QR code, text and two actions. Inside `UiSkeleton`. */
export function QrSharePanelSkeleton() {
  return (
    <View className='gap-4'>
      <SkeletonGroup.Item
        className='self-center'
        style={{ width: QR_SIDE, height: QR_SIDE, borderRadius: QR_RADIUS }}
      />
      <View className='items-center px-4'>
        <UiSkeleton.Line className='w-full' isSmall />
        <UiSkeleton.Line className='w-full' isSmall />
        <UiSkeleton.Line className='w-1/2' isSmall />
      </View>
      <View className='flex-row gap-3'>
        <UiSkeleton.Button className='flex-1' />
        <UiSkeleton.Button className='flex-1' />
      </View>
    </View>
  )
}
