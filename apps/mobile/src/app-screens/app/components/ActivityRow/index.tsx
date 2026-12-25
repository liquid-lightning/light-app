import { type Href, Link } from 'expo-router'
import { ListGroup } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { View } from 'react-native'

import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiText } from '@/ui/UiText'

import { ActivityMark, type ActivityMarkTransition } from './components/ActivityMark'

type Props = {
  icon: LucideIcon
  /** Pairs the icon with the mark heading the row's page, which it grows into. */
  markTransition?: ActivityMarkTransition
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
  markTransition,
  title,
  badge,
  description,
  amount,
  amountCaption,
  onPress,
  href,
}: Props) {
  // Tagged from its first press, for the way there and back. Home and the asset's page list the
  // same rows: tagged all along, their marks would also move between those two.
  const [isMarkShared, setIsMarkShared] = useState(false)

  const parts = (
    <>
      <ListGroup.ItemPrefix>
        <ActivityMark icon={icon} transition={isMarkShared ? markTransition : undefined} />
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

  const row = (
    <UiListGroupPressableItem onPress={onPress} onPressIn={() => setIsMarkShared(true)}>
      {parts}
    </UiListGroupPressableItem>
  )

  if (href === undefined) return row

  return (
    <Link href={href} asChild>
      {row}
    </Link>
  )
}
