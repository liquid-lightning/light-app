import { type Href, Link } from 'expo-router'
import { ListGroup } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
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
} & (
  | { /** Opens the row's details in place, such as a sheet. */ onPress: () => void; href?: never }
  | { /** The row's page. */ href: Href; onPress?: never }
  | { /** Nothing to open, such as a payment still routing. */ onPress?: never; href?: never }
)

/** One transaction in an activity list; pressing it opens its details or its page, when it has one. */
export function ActivityRow({
  icon,
  title,
  badge,
  description,
  amount,
  amountCaption,
  onPress,
  href,
}: Props) {
  const parts = (
    <>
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
    </>
  )

  if (href === undefined && onPress === undefined) return <ListGroup.Item>{parts}</ListGroup.Item>

  const row = <UiListGroupPressableItem onPress={onPress}>{parts}</UiListGroupPressableItem>

  if (href === undefined) return row

  return (
    <Link href={href} asChild>
      {row}
    </Link>
  )
}
