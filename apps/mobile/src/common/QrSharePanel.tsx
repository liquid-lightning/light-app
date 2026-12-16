import * as Clipboard from 'expo-clipboard'
import { Button } from 'heroui-native'
import { CopyIcon, ShareIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Share, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'

import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'qr-share-panel' })

const QR_SIZE = 220
// Scanners need dark modules on a light quiet zone, whatever the app's theme.
const QR_COLOR = '#000000'
const QR_BACKGROUND = '#ffffff'
const QR_QUIET_ZONE = 16

type Props = {
  /** What is shown, copied and shared. */
  value: string
  /** What the QR code encodes, when it differs (an invoice's denser uppercased form). */
  qrValue?: string
  /** The QR code's accessibility label. */
  qrLabel: string
  copyLabel: string
  copiedMessage: string
  shareFailedMessage: string
  /**
   * A long request (an invoice): its text on two lines, cut in the middle, and
   * a QR code at the lowest error correction, which keeps it scannable.
   */
  isLong?: boolean
}

/** Something to pay or send to: its QR code, its text, and ways to pass it on. */
export function QrSharePanel({
  value,
  qrValue = value,
  qrLabel,
  copyLabel,
  copiedMessage,
  shareFailedMessage,
  isLong = false,
}: Props) {
  const { t } = useTranslation()

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(value)

      void emitter.emit('success', { message: copiedMessage })
    } catch {
      void emitter.emit('error', { message: t("Couldn't copy to the clipboard.") })
    }
  }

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
        className='self-center'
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

      <UiText
        variant='body-medium'
        className='text-center font-mono'
        numberOfLines={isLong ? 2 : undefined}
        ellipsizeMode='middle'
        selectable
      >
        {value}
      </UiText>

      <View className='flex-row gap-3'>
        <Button variant='secondary' className='flex-1' onPress={() => void copy()}>
          <UiLucideIcon as={CopyIcon} size={16} className='text-foreground' />
          <Button.Label>{copyLabel}</Button.Label>
        </Button>
        <Button variant='secondary' className='flex-1' onPress={() => void share()}>
          <UiLucideIcon as={ShareIcon} size={16} className='text-foreground' />
          <Button.Label>{t('Share')}</Button.Label>
        </Button>
      </View>
    </View>
  )
}
