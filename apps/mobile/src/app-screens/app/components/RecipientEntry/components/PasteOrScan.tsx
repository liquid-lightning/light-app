import { Button } from 'heroui-native'
import { ClipboardPasteIcon, ScanLineIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { usePasteFromClipboard } from '@/common/use-paste-from-clipboard'
import { logger } from '@/core/logging'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiQrScanner } from '@/ui/UiQrScanner'

const log = logger.child({ module: 'paste-or-scan' })

type Props = {
  isDisabled: boolean
  /** The text pasted or read from a QR code, as it came. */
  onTake: (text: string) => void
}

/** The two ways to fill in a recipient without typing it. */
export function PasteOrScan({ isDisabled, onTake }: Props) {
  const { t } = useTranslation()
  const paste = usePasteFromClipboard()

  return (
    <View className='flex-row gap-3'>
      <Button
        variant='tertiary'
        className='flex-1'
        isDisabled={isDisabled}
        onPress={() => {
          void paste().then(text => {
            if (text !== null) onTake(text)
          })
        }}
      >
        <UiLucideIcon as={ClipboardPasteIcon} size={18} className='text-foreground' />
        <Button.Label>{t('Paste')}</Button.Label>
      </Button>
      <UiQrScanner.Button
        asChild
        isDisabled={isDisabled}
        onScan={onTake}
        onError={error => log.error('Scanning a QR code failed', error)}
      >
        <Button
          variant='tertiary'
          className='flex-1'
          accessibilityLabel={t('Scan')}
          accessibilityHint={t('Scan QR code')}
        >
          <UiLucideIcon as={ScanLineIcon} size={18} className='text-foreground' />
          <Button.Label>{t('Scan')}</Button.Label>
        </Button>
      </UiQrScanner.Button>
    </View>
  )
}
