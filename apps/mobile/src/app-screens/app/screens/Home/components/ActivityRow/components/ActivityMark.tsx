import type { LucideIcon } from 'lucide-react-native'
import { View, type ViewStyle } from 'react-native'
import Animated from 'react-native-reanimated'

import {
  MARK_FACE_SIZE,
  MARK_SIZE,
  MarkFace,
  type MarkFaceProps,
  markTagsOf,
} from '@/common/MoneyHead'
import { SHARED_MOVE } from '@/theme/shared-transition'
import { UiDeboss } from '@/ui/UiDeboss'

const SIZE = 20
// The ink held back to Muted: opacity moves with the icon, a colour would switch at the end.
const MUTED_OPACITY = 0.6

/** A part of the page's mark drawn full size over the middle of the row's icon, scaled to it. */
const overIcon = (size: number, opacity: number): ViewStyle => ({
  position: 'absolute',
  left: (SIZE - size) / 2,
  top: (SIZE - size) / 2,
  width: size,
  height: size,
  opacity,
  transform: [{ scale: SIZE / size }],
})

/** How a row's icon pairs with the `MoneyMark` heading the row's page. */
export type ActivityMarkTransition = {
  tag: string
  /** What that mark shows, when it is not the row's icon. */
  head?: MarkFaceProps
}

type Props = {
  icon: LucideIcon
  /** It stays in its row unless set. */
  transition?: ActivityMarkTransition
}

/**
 * An activity row's icon. Once it is to move, what its page's mark adds lies around it unseen: the
 * circle presses itself into the page on the way there, and the page's own icon takes over.
 */
export function ActivityMark({ icon, transition }: Props) {
  const tags = markTagsOf(transition?.tag)

  return (
    <View style={{ width: SIZE, height: SIZE }}>
      {transition && (
        <Animated.View
          sharedTransitionTag={tags.circle}
          sharedTransitionStyle={SHARED_MOVE}
          style={overIcon(MARK_SIZE, 0)}
        >
          <UiDeboss depth='deep' className='flex-1' />
        </Animated.View>
      )}
      {transition?.head && (
        <Animated.View
          sharedTransitionTag={tags.face}
          sharedTransitionStyle={SHARED_MOVE}
          style={overIcon(MARK_FACE_SIZE, 0)}
        >
          <MarkFace {...transition.head} />
        </Animated.View>
      )}
      <Animated.View
        sharedTransitionTag={tags.rowIcon}
        sharedTransitionStyle={SHARED_MOVE}
        style={overIcon(MARK_FACE_SIZE, MUTED_OPACITY)}
      >
        <MarkFace icon={icon} />
      </Animated.View>
    </View>
  )
}
