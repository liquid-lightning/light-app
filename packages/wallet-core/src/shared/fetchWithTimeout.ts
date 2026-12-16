/**
 * Runs `fetchImpl` with a deadline, aborting through an `AbortController` (React Native has no
 * `AbortSignal.timeout`). An abort of the caller's own `init.signal` is forwarded.
 */
export async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  input: string | URL | Request,
  timeoutMs: number,
  init: RequestInit = {},
): Promise<Response> {
  const controller = new AbortController()
  const outer = init.signal
  const abortFromOuter = () => controller.abort(outer?.reason)

  if (outer?.aborted) {
    controller.abort(outer.reason)
  } else {
    outer?.addEventListener('abort', abortFromOuter, { once: true })
  }

  const timer = setTimeout(() => controller.abort(new FetchTimeoutError(timeoutMs)), timeoutMs)

  try {
    return await fetchImpl(input, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
    outer?.removeEventListener('abort', abortFromOuter)
  }
}

export class FetchTimeoutError extends Error {
  override readonly name = 'FetchTimeoutError'

  constructor(readonly timeoutMs: number) {
    super(`Request timed out after ${timeoutMs} ms.`)
  }
}
