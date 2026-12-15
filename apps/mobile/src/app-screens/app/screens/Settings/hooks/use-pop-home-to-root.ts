import { useNavigationContainerRef } from 'expo-router'
import { type NavigationState, type PartialState, StackActions } from 'expo-router/react-navigation'

// The Home tab's route; its nested state is Home's stack.
const HOME_ROUTE_NAME = '(home)'

function findHomeStackKey(
  state: NavigationState | PartialState<NavigationState> | undefined,
): string | undefined {
  for (const route of state?.routes ?? []) {
    if (route.name === HOME_ROUTE_NAME) return route.state?.key

    const nested = findHomeStackKey(route.state)

    if (nested) return nested
  }

  return undefined
}

/**
 * Pops Home's stack back to its root, without switching tabs: after an account
 * leaves, screens opened for it have nothing left to show. A Home stack that
 * never mounted has nothing to pop.
 */
export function usePopHomeToRoot() {
  const navigationRef = useNavigationContainerRef()

  return () => {
    if (!navigationRef.isReady()) return

    const target = findHomeStackKey(navigationRef.getRootState())

    if (target) navigationRef.dispatch({ ...StackActions.popToTop(), target })
  }
}
