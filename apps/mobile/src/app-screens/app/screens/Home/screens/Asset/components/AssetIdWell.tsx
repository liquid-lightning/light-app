import { Button, Card } from 'heroui-native'
import { CopyIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useCopyToClipboard } from '@/common/use-copy-to-clipboard'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

// Four groups of four characters a line: a 64-character id reads as a 4×4 block to compare.
const GROUP = 4
const GROUPS_PER_LINE = 4

/** An asset's full ID in groups to compare by eye, with its copy button. */
export function AssetIdWell({ assetId }: { assetId: string }) {
  const { t } = useTranslation()
  const copy = useCopyToClipboard()
  const groups = assetId.match(new RegExp(`.{1,${GROUP}}`, 'g')) ?? []
  const lines = Array.from({ length: Math.ceil(groups.length / GROUPS_PER_LINE) }, (_, line) =>
    groups.slice(line * GROUPS_PER_LINE, (line + 1) * GROUPS_PER_LINE).join(' '),
  )

  return (
    <Card className='flex-row items-start gap-2'>
      <View className='flex-1 gap-1.5'>
        <UiText variant='body-small' className='text-muted'>
          {t('Asset ID')}
        </UiText>
        <UiText
          variant='body-medium'
          className='font-mono'
          selectable
          accessibilityLabel={t('Asset ID {{id}}', { id: assetId })}
        >
          {lines.join('\n')}
        </UiText>
      </View>
      <Button
        variant='tertiary'
        size='sm'
        isIconOnly
        accessibilityLabel={t('Copy asset ID')}
        onPress={() => void copy(assetId, t('Asset ID copied'))}
      >
        <UiLucideIcon as={CopyIcon} size={16} className='text-foreground' />
      </Button>
    </Card>
  )
}
