import { type Href, Link } from 'expo-router'
import { ListGroup } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import Animated from 'react-native-reanimated'

import { ENTRY_TRANSITION } from '@/app-screens/app/screens/Home/entry-mark'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiText } from '@/ui/UiText'

type Props = {
  icon: LucideIcon
  /** Pairs the icon with the mark heading the transaction's page, which it grows into. */
  markTransitionTag?: string
  title: string
  /** Under the amount, such as a status chip; the title and description keep their width. */
  badge?: ReactNode
  description: string
  amount?: string
  /** Under the amount. */
  amountCaption?: string
} & (
  | {
      /** Opens the row's details, such as its page with the mark growing into it. */
      onPress: () => void
      href?: never
    }
  | { /** The row's page. */ href: Href; onPress?: never }
  | { /** Nothing to open, such as a payment still routing. */ onPress?: never; href?: never }
)

/** One transaction in an activity list; pressing it opens its details or its page, when it has one. */
export function ActivityRow({
  icon,
  markTransitionTag,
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
        {(() => {
          const mark = <UiLucideIcon as={icon} size={20} className='text-muted' />
          if (markTransitionTag === undefined) return mark

          return (
            <Animated.View
              sharedTransitionTag={markTransitionTag}
              sharedTransitionStyle={ENTRY_TRANSITION}
            >
              {mark}
            </Animated.View>
          )
        })()}
      </ListGroup.ItemPrefix>
      <ListGroup.ItemContent>
        <ListGroup.ItemTitle numberOfLines={1}>{title}</ListGroup.ItemTitle>
        <ListGroup.ItemDescription numberOfLines={1}>{description}</ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      {(amount !== undefined || badge) && (
        <ListGroup.ItemSuffix className='max-w-1/2 items-end gap-1'>
          {amount !== undefined && (
            <UiText variant='title-small' numberOfLines={1}>
              {amount}
            </UiText>
          )}
          {/* heroui's Chip aligns itself to the start; its slot sits at the end, under the amount. */}
          {badge && <View className='self-end'>{badge}</View>}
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
