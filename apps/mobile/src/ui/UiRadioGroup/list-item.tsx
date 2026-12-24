import { Label, Radio, RadioGroup } from 'heroui-native'
import { useState } from 'react'

import UiBottomSheetControlled from '@/ui/UiBottomSheet/controlled'
import UiListGroupValueItem from '@/ui/UiListGroup/value-item'

type Option<V extends string> = {
  value: V
  label: string
}

type Props<V extends string> = {
  /** The row's title, and the heading of the options. */
  title: string
  options: readonly Option<V>[]
  value: V
  onValueChange: (value: V) => void
  isDisabled?: boolean
}

/**
 * One choice of several as a `ListGroup` row: its title and current option, opening the options
 * in a sheet that a pick closes.
 */
export default function UiRadioGroupListItem<V extends string>({
  title,
  options,
  value,
  onValueChange,
  isDisabled,
}: Props<V>) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <UiListGroupValueItem
        title={title}
        value={options.find(option => option.value === value)?.label}
        isDisabled={isDisabled}
        onPress={() => setIsOpen(true)}
      />
      <UiBottomSheetControlled isOpen={isOpen} onOpenChange={setIsOpen} title={title}>
        <RadioGroup
          accessibilityLabel={title}
          value={value}
          className='gap-0'
          onValueChange={next => {
            const option = options.find(candidate => candidate.value === next)

            if (option) onValueChange(option.value)
            setIsOpen(false)
          }}
        >
          {options.map(option => (
            <RadioGroup.Item key={option.value} value={option.value} className='py-3'>
              <Label>{option.label}</Label>
              <Radio />
            </RadioGroup.Item>
          ))}
        </RadioGroup>
      </UiBottomSheetControlled>
    </>
  )
}
