import type { Http } from '../../../../ports'
import { fetchWithTimeout } from '../../../../shared/fetchWithTimeout'

/** As long as the native Esplora client waits for an answer. */
const ESPLORA_TIMEOUT_MS = 30_000

/** GETs `path` from the Esplora HTTP API at `esploraUrl`. */
export function fetchEsplora(http: Http, esploraUrl: string, path: string): Promise<Response> {
  return fetchWithTimeout(
    http.fetch,
    `${esploraUrl.trim().replace(/\/+$/u, '')}${path}`,
    ESPLORA_TIMEOUT_MS,
  )
}
