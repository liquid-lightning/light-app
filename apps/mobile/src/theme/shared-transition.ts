import { Easing, ReduceMotion, SharedTransition } from 'react-native-reanimated'

/**
 * How an element both pages show moves from one to the other. A transition uses the builder of
 * the view it starts from, so both views of a pair get this one. With Reduce Motion the views
 * show in their own places.
 *
 * Only a view's own frame and styles animate, never the size of what it holds: draw the content at
 * its larger size on both pages and scale the smaller one down with `transform`. What differs
 * between the pages lies on both, unseen on one, so the two cross over by `opacity`.
 */
export const SHARED_MOVE = SharedTransition.duration(400)
  .easing(Easing.out(Easing.cubic))
  .reduceMotion(ReduceMotion.System)
