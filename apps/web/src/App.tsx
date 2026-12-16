import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { ErrorBoundary } from 'react-error-boundary'

import { queryClient } from '@/api/client'
import { ErrorFallback } from '@/common/ErrorFallback'
import { TransactionFlowDialog } from '@/common/TransactionFlowDialog'
import { reportError } from '@/core/errors/report'
import { router } from '@/routes/router'

import { ThemeProvider } from './contexts/ThemeProvider'

export function App() {
  return (
    // Outermost backstop for failures outside the router (providers, shell).
    // Route render failures are caught and reported by the router itself.
    <ErrorBoundary
      onError={(error, info) =>
        reportError(error, {
          captureOrigin: false,
          module: 'app-root',
          context: { componentStack: info.componentStack },
        })
      }
      fallbackRender={({ error }) => (
        <ErrorFallback error={error} onReset={() => window.location.reload()} />
      )}
    >
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
          <TransactionFlowDialog />
        </QueryClientProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}
