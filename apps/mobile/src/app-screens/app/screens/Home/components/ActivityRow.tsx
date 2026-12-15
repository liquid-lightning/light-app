import { ListGroup } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

type Props = {
  icon: LucideIcon
  title: string
  /** Beside the title, such as a status chip. */
  badge?: ReactNode
  description: string
  amount?: string
  /** Under the amount. */
  amountCaption?: string
  onPress: () => void
}

/** One transaction in an activity list; pressing it opens its details. */
export function ActivityRow({
  icon,
  title,
  badge,
  description,
  amount,
  amountCaption,
  onPress,
}: Props) {
  return (
    <ListGroup.Item onPress={onPress} accessibilityRole='button'>
      <ListGroup.ItemPrefix>
        <UiLucideIcon as={icon} size={20} className='text-muted' />
      </ListGroup.ItemPrefix>
      <ListGroup.ItemContent>
        <View className='flex-row items-center gap-2'>
          <ListGroup.ItemTitle numberOfLines={1} className='shrink'>
            {title}
          </ListGroup.ItemTitle>
          {badge}
        </View>
        <ListGroup.ItemDescription numberOfLines={1}>{description}</ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      {amount !== undefined && (
        <ListGroup.ItemSuffix className='max-w-1/2 items-end gap-1'>
          <UiText variant='title-small' numberOfLines={1}>
            {amount}
          </UiText>
          {amountCaption !== undefined && (
            <UiText variant='body-small' className='text-muted' numberOfLines={1}>
              {amountCaption}
            </UiText>
          )}
        </ListGroup.ItemSuffix>
      )}
    </ListGroup.Item>
  )
}
