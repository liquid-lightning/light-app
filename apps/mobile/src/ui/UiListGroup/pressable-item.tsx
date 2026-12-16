import { ListGroup, PressableFeedback } from 'heroui-native'
import type { ComponentProps, ReactNode } from 'react'

type Props = Omit<ComponentProps<typeof PressableFeedback>, 'children' | 'asChild'> & {
  /** The row's `ListGroup.Item*` parts. */
  children: ReactNode
  /** Lays out the row's parts. */
  itemClassName?: string
}

/**
 * A `ListGroup` row that acts as a button: press feedback and the button role,
 * as heroui recommends for pressable rows. Takes `onPress` itself, or from a
 * `Link asChild` or a `Select.Trigger asChild` around it.
 */
export default function UiListGroupPressableItem({
  children,
  itemClassName,
  animation = false,
  ...rest
}: Props) {
  return (
    <PressableFeedback role='button' {...rest} animation={animation}>
      <PressableFeedback.Scale>
        {/* The feedback root takes the press; the item only lays out the row. */}
        <ListGroup.Item disabled className={itemClassName}>
          {children}
        </ListGroup.Item>
      </PressableFeedback.Scale>
      <PressableFeedback.Ripple />
    </PressableFeedback>
  )
}
