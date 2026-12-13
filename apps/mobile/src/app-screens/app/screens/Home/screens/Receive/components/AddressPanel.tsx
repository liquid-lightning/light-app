import * as Clipboard from 'expo-clipboard'
import { Button, Popover } from 'heroui-native'
import { CopyIcon, InfoIcon, ShareIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Share, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'

import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'receive' })

const QR_SIZE = 200
// Scanners need dark modules on a light quiet zone, whatever the app's theme.
const QR_COLOR = '#000000'
const QR_BACKGROUND = '#ffffff'
const QR_QUIET_ZONE = 16

type Props = {
  label: string
  /** What the info button says it explains. */
  infoLabel: string
  /** What this kind of address is for. */
  hint: string
  address: string
}

/** One address to receive on: its QR code, its text, and ways to pass it on. */
export function AddressPanel({ label, infoLabel, hint, address }: Props) {
  const { t } = useTranslation()

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(address)

      void emitter.emit('success', { message: t('Address copied') })
    } catch {
      void emitter.emit('error', { message: t("Couldn't copy to the clipboard.") })
    }
  }

  const share = async () => {
    try {
      await Share.share({ message: address })
    } catch (error) {
      log.error('Sharing the address failed', error)
      void emitter.emit('error', { message: t("Couldn't share the address.") })
    }
  }

  return (
    <View className='gap-4'>
      <View className='flex-row items-center gap-1'>
        <UiText variant='title-small'>{label}</UiText>
        <Popover>
          <Popover.Trigger asChild>
            <Button variant='ghost' size='sm' isIconOnly accessibilityLabel={infoLabel}>
              <UiLucideIcon as={InfoIcon} size={18} className='text-muted' />
            </Button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Overlay />
            <Popover.Content presentation='popover' width={300}>
              <Popover.Title>{label}</Popover.Title>
              <Popover.Description>{hint}</Popover.Description>
            </Popover.Content>
          </Popover.Portal>
        </Popover>
      </View>

      <View
        className='self-center'
        accessible
        accessibilityRole='image'
        accessibilityLabel={t('QR code of this address')}
      >
        <QRCode
          value={address}
          size={QR_SIZE}
          color={QR_COLOR}
          backgroundColor={QR_BACKGROUND}
          quietZone={QR_QUIET_ZONE}
        />
      </View>

      <UiText variant='body-medium' className='text-center font-mono' selectable>
        {address}
      </UiText>

      <View className='flex-row gap-3'>
        <Button variant='secondary' className='flex-1' onPress={() => void copy()}>
          <UiLucideIcon as={CopyIcon} size={16} className='text-foreground' />
          <Button.Label>{t('Copy address')}</Button.Label>
        </Button>
        <Button variant='secondary' className='flex-1' onPress={() => void share()}>
          <UiLucideIcon as={ShareIcon} size={16} className='text-foreground' />
          <Button.Label>{t('Share')}</Button.Label>
        </Button>
      </View>
    </View>
  )
}
