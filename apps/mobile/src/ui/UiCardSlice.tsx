import type { ComponentProps } from 'react'
import { View } from 'react-native'

import { cn } from '@/theme/utils'

type Props = ComponentProps<typeof View> & {
  /** The card's first slice: rounds its top and pads above it. */
  isFirst?: boolean
  /** The card's last slice: rounds its bottom and pads below it. */
  isLast?: boolean
}

/**
 * One slice of a card drawn in parts, such as a list whose items each draw their share of their
 * section's card: the card's surface and side insets, with its rounded top on the first slice and
 * its rounded bottom on the last. A slice that is both is the whole card.
 */
export function UiCardSlice({ isFirst = false, isLast = false, className, ...rest }: Props) {
  return (
    <View
      {...rest}
      className={cn(
        'bg-surface px-4',
        isFirst && 'rounded-t-3xl pt-4',
        isLast && 'rounded-b-3xl pb-4',
        className,
      )}
    />
  )
}
