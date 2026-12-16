import { ListGroup, Select } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

type Option<V extends string> = {
  value: V
  label: string
}

type Props<V extends string> = {
  icon: LucideIcon
  /** The row's title, and the heading of the options. */
  title: string
  options: readonly Option<V>[]
  value: V
  onValueChange: (value: V) => void
}

/**
 * A `Select` drawn as a `ListGroup` row: its icon, title and current option,
 * opening the options in a dialog. Renders inside a `ListGroup`.
 */
export default function UiSelectListItem<V extends string>({
  icon,
  title,
  options,
  value,
  onValueChange,
}: Props<V>) {
  const current = options.find(option => option.value === value)

  return (
    <Select
      presentation='dialog'
      value={current && { value: current.value, label: current.label }}
      onValueChange={option => {
        const next = options.find(candidate => candidate.value === option?.value)
        if (next) onValueChange(next.value)
      }}
    >
      <Select.Trigger variant='unstyled' asChild>
        <UiListGroupPressableItem>
          <ListGroup.ItemPrefix>
            <UiLucideIcon as={icon} size={20} className='text-accent' />
          </ListGroup.ItemPrefix>
          <ListGroup.ItemContent>
            <ListGroup.ItemTitle>{title}</ListGroup.ItemTitle>
            {current !== undefined && (
              <ListGroup.ItemDescription>{current.label}</ListGroup.ItemDescription>
            )}
          </ListGroup.ItemContent>
          <ListGroup.ItemSuffix />
        </UiListGroupPressableItem>
      </Select.Trigger>
      <Select.Portal>
        <Select.Overlay />
        <Select.Content presentation='dialog'>
          <Select.ListLabel>{title}</Select.ListLabel>
          {options.map(option => (
            <Select.Item key={option.value} value={option.value} label={option.label} />
          ))}
        </Select.Content>
      </Select.Portal>
    </Select>
  )
}
