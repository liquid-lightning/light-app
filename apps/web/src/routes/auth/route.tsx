import { createRoute, lazyRouteComponent } from '@tanstack/react-router'

import { rootRoute } from '@/routes/__root'

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth',
  component: lazyRouteComponent(() => import('./index')),
})
