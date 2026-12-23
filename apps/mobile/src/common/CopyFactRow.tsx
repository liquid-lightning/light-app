import { ListGroup } from 'heroui-native'
import { CopyIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useCopyToClipboard } from '@/common/use-copy-to-clipboard'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

type Props = {
  label: string
  /** A long identifier, cut in the middle on its line. */
  value: string
  /** Shown once copied. */
  copiedMessage: string
}

/** One fact that is a long identifier, inside a `ListGroup`; pressing it copies it. */
export function CopyFactRow({ label, value, copiedMessage }: Props) {
  const { t } = useTranslation()
  const copy = useCopyToClipboard()

  return (
    <UiListGroupPressableItem
      onPress={() => void copy(value, copiedMessage)}
      accessibilityLabel={`${label}, ${value}`}
      accessibilityHint={t('Copy')}
    >
      <ListGroup.ItemContent>
        <ListGroup.ItemDescription>{label}</ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      <ListGroup.ItemSuffix className='max-w-2/3 flex-row items-center gap-2'>
        <ListGroup.ItemTitle numberOfLines={1} ellipsizeMode='middle' className='shrink'>
          {value}
        </ListGroup.ItemTitle>
        <UiLucideIcon as={CopyIcon} size={16} className='text-muted' />
      </ListGroup.ItemSuffix>
    </UiListGroupPressableItem>
  )
}
