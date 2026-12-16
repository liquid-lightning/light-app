import type { Http } from '../../../../ports'
import { fetchWithTimeout } from '../../../../shared/fetchWithTimeout'
import type { LiquidChainBackend } from '../../chains/LiquidChainRecord'

const MS_PER_SECOND = 1000

/** GETs `path` (Esplora HTTP API) from the chain's backend, with its headers and its timeout. */
export function fetchLiquidBackend(
  http: Http,
  backend: LiquidChainBackend,
  path: string,
): Promise<Response> {
  const url = `${backend.url.replace(/\/+$/, '')}${path}`
  const init: RequestInit = {
    headers: Object.fromEntries(
      (backend.headers ?? []).filter(({ name }) => name).map(({ name, value }) => [name, value]),
    ),
  }

  return backend.timeout === undefined
    ? http.fetch(url, init)
    : fetchWithTimeout(http.fetch, url, backend.timeout * MS_PER_SECOND, init)
}
