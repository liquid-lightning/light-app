import { Button, Popover } from 'heroui-native'
import { InfoIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { QrSharePanel } from './QrSharePanel'

type Props = {
  label: string
  /** What the info button says it explains. */
  infoLabel: string
  /** What this kind of address is for. */
  hint: string
  address: string
}

/** One address to receive on: what it is, its QR code, its text, and ways to pass it on. */
export function AddressPanel({ label, infoLabel, hint, address }: Props) {
  const { t } = useTranslation()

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

      <QrSharePanel
        value={address}
        qrLabel={t('QR code of this address')}
        copyLabel={t('Copy address')}
        copiedMessage={t('Address copied')}
        shareFailedMessage={t("Couldn't share the address.")}
      />
    </View>
  )
}
