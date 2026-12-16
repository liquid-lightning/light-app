import { ListGroup } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ComponentProps } from 'react'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

type Props = Omit<ComponentProps<typeof UiListGroupPressableItem>, 'children'> & {
  icon: LucideIcon
  title: string
  /** A second line, such as the action's progress. */
  description?: string
}

/** A pressable `ListGroup` row for a destructive action: its icon and title in the danger colour. */
export default function UiListGroupPressableItemDanger({
  icon,
  title,
  description,
  ...rest
}: Props) {
  return (
    <UiListGroupPressableItem {...rest}>
      <ListGroup.ItemPrefix>
        <UiLucideIcon as={icon} size={20} className='text-danger' />
      </ListGroup.ItemPrefix>
      <ListGroup.ItemContent>
        <ListGroup.ItemTitle className='text-danger'>{title}</ListGroup.ItemTitle>
        {description !== undefined && (
          <ListGroup.ItemDescription>{description}</ListGroup.ItemDescription>
        )}
      </ListGroup.ItemContent>
    </UiListGroupPressableItem>
  )
}
