import { View } from 'react-native'

import { cn } from '@/theme/utils'
import { UiDeboss } from '@/ui/UiDeboss'

/** The groove's height. */
export const GROOVE_HEIGHT = 10
// Its fills' inset from the walls.
const INSET = 2

type Segment = {
  /** Its part of the groove's length, 0 to 1; the parts may leave the rest empty. */
  share: number
  /** Its fill, such as `bg-accent`. */
  className: string
}

type Props = {
  /** The fills, left to right; none for the empty groove. */
  segments: Segment[]
}

/**
 * A split of one amount drawn as a groove pressed into the page and filled from the left. The
 * caller labels it; it is one image to a screen reader.
 */
export function Groove({ segments }: Props) {
  const filled = segments.filter(segment => segment.share > 0)
  const empty = 1 - filled.reduce((sum, segment) => sum + segment.share, 0)

  return (
    <UiDeboss
      depth='shallow'
      on='raised'
      accessibilityRole='image'
      className='flex-row overflow-hidden'
      style={{ height: GROOVE_HEIGHT, padding: INSET, gap: INSET }}
    >
      {filled.map((segment, index) => (
        <View
          // The segments are positional: the same index is the same part of the split.
          key={index}
          className={cn('rounded-full', segment.className)}
          style={{ flexGrow: segment.share, flexBasis: 0, minWidth: GROOVE_HEIGHT - INSET * 2 }}
        />
      ))}
      {/* The rest of the length stays empty. */}
      {empty > 0.001 && <View style={{ flexGrow: empty, flexBasis: 0 }} />}
    </UiDeboss>
  )
}
