import { BottomSheet, type BottomSheetRef, ListGroup } from 'heroui-native'
import { ChevronRightIcon } from 'lucide-react-native'
import { type ReactNode, type Ref, useState } from 'react'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

type RowProps = {
  label: string
  value: string
  /** Shown quietly after the value. */
  detail?: ReactNode
  isDisabled: boolean
  onPress: () => void
}

/** The row of a fact that can change, inside a `DetailList`; what it opens is the caller's. */
export function EditableFactRow({ label, value, detail, isDisabled, onPress }: RowProps) {
  return (
    <UiListGroupPressableItem
      isDisabled={isDisabled}
      accessibilityLabel={`${label}, ${value}`}
      onPress={onPress}
    >
      <ListGroup.ItemContent>
        <ListGroup.ItemDescription>{label}</ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      <ListGroup.ItemSuffix className='max-w-2/3 flex-row items-center gap-1.5'>
        <ListGroup.ItemTitle className='shrink' numberOfLines={1}>
          {value}
        </ListGroup.ItemTitle>
        {detail}
        <UiLucideIcon as={ChevronRightIcon} size={16} className='text-muted' />
      </ListGroup.ItemSuffix>
    </UiListGroupPressableItem>
  )
}

type Props = Omit<RowProps, 'onPress'> & {
  /** The sheet, for `children` to dismiss once they have an answer. */
  ref: Ref<BottomSheetRef>
  /** What changes the fact, in its sheet. */
  children: ReactNode
}

/** A fact with a working default, inside a `DetailList`; a press opens a sheet to change it. */
export function EditableFact({ ref, label, value, detail, isDisabled, children }: Props) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <EditableFactRow
        label={label}
        value={value}
        detail={detail}
        isDisabled={isDisabled}
        onPress={() => setIsOpen(true)}
      />
      {isOpen && (
        <BottomSheet ref={ref} initialDetentIndex={0} onDidDismiss={() => setIsOpen(false)}>
          <BottomSheet.Content>
            <BottomSheet.Body className='gap-4'>
              <BottomSheet.Title>{label}</BottomSheet.Title>
              {children}
            </BottomSheet.Body>
          </BottomSheet.Content>
        </BottomSheet>
      )}
    </>
  )
}
