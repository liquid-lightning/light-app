import { Easing, ReduceMotion, SharedTransition } from 'react-native-reanimated'

/** The white action: Intro's Create wallet becomes Create's I saved the phrase. */
export const ACTION_TRANSITION_TAG = 'onboarding-action'

/**
 * How the white action moves, in both directions: a transition uses the
 * builder of the view it starts from, so both pills get this one. The pill
 * moves to its new frame and state while its label crosses over: the old
 * words are gone by mid-move, the new ones fade in as it lands. Off with
 * Reduce Motion: the pills then show in their own places.
 */
export const ACTION_TRANSITION = SharedTransition.duration(450)
  .easing(Easing.out(Easing.cubic))
  .fadeContent({ fadeOut: { end: 0.5 }, fadeIn: { duration: 200 } })
  .reduceMotion(ReduceMotion.System)
