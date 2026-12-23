import {
  type DefaultedQueryObserverOptions,
  type DefaultError,
  hashKey,
  type MutationKey,
  type MutationOptions,
  type QueryKey,
  QueryClient,
  type QueryObserverOptions,
} from '@tanstack/react-query'

/** What a story puts in its cache before it renders. */
export type StoryCacheSeed = (client: QueryClient) => void

/** A request that never settles: a query nothing seeded stays loading, a mutation pending. */
function neverSettles(): Promise<never> {
  return new Promise(() => {})
}

/**
 * The query client of one story. Nothing it holds comes from the wallet core: a query shows
 * what the story seeded or stays loading, and a mutation stays pending unless the story seeded
 * its outcome (`seedMutation`). Seeded data never goes
 * stale, polls or refetches, so a story keeps the state it was written for.
 */
class StoryQueryClient extends QueryClient {
  private readonly outcomes = new Map<string, () => Promise<unknown>>()

  seedOutcome(mutationKey: MutationKey, outcome: () => Promise<unknown>) {
    this.outcomes.set(hashKey(mutationKey), outcome)
  }

  override defaultQueryOptions<
    TQueryFnData = unknown,
    TError = DefaultError,
    TData = TQueryFnData,
    TQueryData = TQueryFnData,
    TQueryKey extends QueryKey = QueryKey,
    TPageParam = never,
  >(
    options:
      | QueryObserverOptions<TQueryFnData, TError, TData, TQueryData, TQueryKey, TPageParam>
      | DefaultedQueryObserverOptions<TQueryFnData, TError, TData, TQueryData, TQueryKey>,
  ): DefaultedQueryObserverOptions<TQueryFnData, TError, TData, TQueryData, TQueryKey> {
    return {
      ...super.defaultQueryOptions(options),
      queryFn: neverSettles,
      staleTime: Infinity,
      refetchInterval: false,
      refetchOnMount: false,
      refetchOnReconnect: false,
      refetchOnWindowFocus: false,
      retry: false,
      retryOnMount: false,
    }
  }

  override defaultMutationOptions<T extends MutationOptions<unknown, unknown, unknown, unknown>>(
    options?: T,
  ): T {
    const defaulted = super.defaultMutationOptions(options)
    const outcome = defaulted?.mutationKey && this.outcomes.get(hashKey(defaulted.mutationKey))

    return { ...defaulted, mutationFn: outcome ?? neverSettles }
  }
}

/** Settles a mutation's runs with `outcome`, for a story of what follows it. */
export function seedMutation(
  client: QueryClient,
  { mutationKey }: { mutationKey?: MutationKey },
  outcome: () => Promise<unknown>,
) {
  if (!(client instanceof StoryQueryClient) || !mutationKey) {
    throw new Error('A story seeds the mutations its own client runs, by their key')
  }

  client.seedOutcome(mutationKey, outcome)
}

/** Puts a failed read under `queryKey`, as the query would hold after `error`. */
export function seedQueryError(
  client: QueryClient,
  { queryKey }: { queryKey: QueryKey },
  error: DefaultError,
) {
  client
    .getQueryCache()
    .build(client, { queryKey })
    .setState({ status: 'error', error, errorUpdatedAt: Date.now(), fetchStatus: 'idle' })
}

/** A story's query client, filled by `seed`. */
export function createStoryQueryClient(seed?: StoryCacheSeed): QueryClient {
  const client = new StoryQueryClient()

  seed?.(client)

  return client
}
