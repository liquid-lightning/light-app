import { useReactQueryDevTools } from '@dev-plugins/react-query'
import { captureTraceOrigin, type LogFields, type TraceOrigin } from '@repo/logger'
import {
  CancelledError,
  focusManager,
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import axios from 'axios'
import type { PropsWithChildren } from 'react'
import { AppState } from 'react-native'

import { logger } from '@/core/logging'

const queryLog = logger.child({ module: 'query' })

/** What a failure record says instead of the generic one, for an operation that knows more. */
type LogContext = { message: string; fields?: LogFields }

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: { logContext?: LogContext }
    mutationMeta: { logContext?: LogContext }
  }
}

// React Native has no window focus: the app being in the foreground is the
// focus that polling pauses without and that `refetchOnWindowFocus` reacts to.
focusManager.setEventListener(setFocused => {
  const subscription = AppState.addEventListener('change', state => {
    setFocused(state === 'active')
  })

  return () => subscription.remove()
})

const mutationOrigins = new WeakMap<object, TraceOrigin>()

// Cancellation is ordinary control flow: a superseded or unmounted request is
// not a failure worth a diagnostic record.
function isExpectedCancellation(error: unknown): boolean {
  if (error instanceof CancelledError) return true
  if (axios.isCancel(error)) return true

  return error instanceof Error && error.name === 'AbortError'
}

// Error codes (a transport's, the wallet core's) and HTTP statuses stay
// queryable, so offline, authorization and vault outcomes can be filtered out
// of the logs without dropping them at the source.
function errorFields(error: unknown): LogFields {
  const code =
    typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
      ? { code: error.code }
      : {}

  if (!axios.isAxiosError(error) || error.response === undefined) return code

  return { ...code, status: error.response.status }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError(error, query) {
      if (isExpectedCancellation(error)) return

      queryLog.error(
        query.meta?.logContext?.message ?? 'Query failed',
        error,
        {
          queryFamily: typeof query.queryKey[0] === 'string' ? query.queryKey[0] : 'unknown',
          hasCachedData: query.state.data !== undefined,
          ...errorFields(error),
          ...query.meta?.logContext?.fields,
        },
        { captureOrigin: false },
      )
    },
  }),
  mutationCache: new MutationCache({
    onMutate(_variables, mutation) {
      mutationOrigins.set(mutation, captureTraceOrigin())
    },
    onError(error, _variables, _context, mutation) {
      if (isExpectedCancellation(error)) return

      queryLog.error(
        mutation.meta?.logContext?.message ?? 'Mutation failed',
        error,
        {
          mutationFamily:
            typeof mutation.options.mutationKey?.[0] === 'string'
              ? mutation.options.mutationKey[0]
              : 'unknown',
          ...errorFields(error),
          ...mutation.meta?.logContext?.fields,
        },
        {
          originStack: mutationOrigins.get(mutation)?.stack,
        },
      )
    },
    onSettled(_data, _error, _variables, _context, mutation) {
      mutationOrigins.delete(mutation)
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      gcTime: 5 * 60 * 1000,
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
})

export function APIProvider({ children }: PropsWithChildren) {
  useReactQueryDevTools(queryClient)
  return (
    // Provide the client to your App
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}
