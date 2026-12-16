import { captureTraceOrigin, type TraceOrigin } from '@repo/logger'
import { isEvmUserRejection } from '@repo/web3/evm'
import { isLiquidUserRejection } from '@repo/web3/liquid'
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

import { reportError } from '@/core/errors/report'

// The `mutate()` call site, captured before the mutation crosses its async
// boundary; keyed per Mutation instance so concurrent runs stay isolated.
const mutationOrigins = new WeakMap<object, TraceOrigin>()

/** First key segment as a low-cardinality family name for diagnostics. */
function getKeyFamily(key: readonly unknown[] | undefined): string {
  const family = key?.[0]
  return typeof family === 'string' || typeof family === 'number' ? String(family) : 'unknown'
}

/**
 * The single technical reporting path for queries and mutations. Call sites
 * own user feedback only and must not report the same failure again.
 */
export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) =>
      reportError(error, {
        // The rejection stack is primary; this callback would only add its own.
        captureOrigin: false,
        module: 'query',
        message: 'Query failed',
        context: { queryFamily: getKeyFamily(query.queryKey) },
      }),
  }),
  mutationCache: new MutationCache({
    onMutate: (_variables, mutation) => {
      mutationOrigins.set(mutation, captureTraceOrigin())
    },
    onError: (error, _variables, _context, mutation) => {
      // A rejection in the wallet is the user's decision, not an incident.
      if (isEvmUserRejection(error) || isLiquidUserRejection(error)) return

      reportError(error, {
        module: 'query',
        message: 'Mutation failed',
        originStack: mutationOrigins.get(mutation)?.stack,
        context: {
          mutationFamily: getKeyFamily(mutation.options.mutationKey),
        },
      })
    },
    onSettled: (_data, _error, _variables, _context, mutation) => {
      mutationOrigins.delete(mutation)
    },
  }),
})
