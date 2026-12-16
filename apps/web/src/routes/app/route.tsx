import { createRoute, lazyRouteComponent } from '@tanstack/react-router'

import { rootRoute } from '@/routes/__root'

/** Pathless app layout: contributes the `app` id, not a URL segment. */
export const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  component: lazyRouteComponent(() => import('./index')),
})
