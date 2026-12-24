import { ListGroup } from 'heroui-native'
import type { ComponentProps } from 'react'

import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

type Props = Omit<ComponentProps<typeof UiListGroupPressableItem>, 'children'> & {
  title: string
  /** What it is set to, or how many there are behind it. */
  value?: string
}

/** A pressable `ListGroup` row that leads somewhere: its title, its current value and a chevron. */
export default function UiListGroupValueItem({ title, value, ...rest }: Props) {
  return (
    <UiListGroupPressableItem {...rest}>
      <ListGroup.ItemContent>
        <ListGroup.ItemTitle>{title}</ListGroup.ItemTitle>
      </ListGroup.ItemContent>
      {value !== undefined && (
        <ListGroup.ItemDescription className='max-w-1/2 shrink' numberOfLines={1}>
          {value}
        </ListGroup.ItemDescription>
      )}
      <ListGroup.ItemSuffix />
    </UiListGroupPressableItem>
  )
}
