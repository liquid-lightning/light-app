import { createRouter } from '@tanstack/react-router'

import { queryClient } from '@/api/client'
import { ErrorFallback } from '@/common/ErrorFallback'
import { reportError } from '@/core/errors/report'
import { rootRoute } from '@/routes/__root'
import { appTree } from '@/routes/app/route.tree'
import { Route as authRoute } from '@/routes/auth/route'

const routeTree = rootRoute.addChildren([appTree, authRoute])

export const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  // Staleness is owned by TanStack Query, not the router.
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  // Route render and loader failures stop here, inside the app shell.
  defaultOnCatch: (error, errorInfo) =>
    reportError(error, {
      captureOrigin: false,
      module: 'router',
      context: { componentStack: errorInfo?.componentStack },
    }),
  defaultErrorComponent: ({ error, reset }) => (
    <ErrorFallback
      error={error}
      onReset={() => {
        reset()
        // Re-run loaders too: a loader failure would otherwise persist.
        void router.invalidate()
      }}
    />
  ),
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
