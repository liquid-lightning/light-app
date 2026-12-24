import Animated from 'react-native-reanimated'

import { SHARED_MOVE } from '@/theme/shared-transition'

import UiAvatarInitial from './initial'

// heroui's `sm` and `lg` avatars and their letters: the letter is drawn large and scaled.
const LARGE = 64
const SIZES = {
  sm: { circle: 40, letterScale: 12 / 16 },
  lg: { circle: LARGE, letterScale: 1 },
}

type Props = {
  /** Its first letter shows. */
  name: string
  size: keyof typeof SIZES
  /** The same on both pages, once on each. */
  transitionTag: string
}

/** `UiAvatarInitial` that grows from a list's row into its page's head, and back. */
export default function UiAvatarInitialShared({ name, size, transitionTag }: Props) {
  const { circle, letterScale } = SIZES[size]

  return (
    <Animated.View
      sharedTransitionTag={transitionTag}
      sharedTransitionStyle={SHARED_MOVE}
      className='bg-default items-center justify-center overflow-hidden'
      style={{ width: circle, height: circle, borderRadius: circle / 2 }}
    >
      <Animated.View
        sharedTransitionTag={`${transitionTag}-letter`}
        sharedTransitionStyle={SHARED_MOVE}
        style={{ width: LARGE, height: LARGE, flexShrink: 0, transform: [{ scale: letterScale }] }}
      >
        <UiAvatarInitial
          size='lg'
          name={name}
          // The letter is there from the first frame: it is what moves.
          animation='disable-all'
          // The circle around it is the one that grows.
          className='bg-transparent'
        />
      </Animated.View>
    </Animated.View>
  )
}
