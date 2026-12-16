import type { ChainRecord } from './ChainRecord'

/**
 * A page of the chain's block explorer (`settings.explorerUrl`), at `path` below it; null when
 * the chain names no explorer.
 */
export function explorerPageUrl(chain: ChainRecord, path: string): string | null {
  const { explorerUrl } = chain.settings

  return explorerUrl ? `${explorerUrl.replace(/\/+$/u, '')}/${path}` : null
}

/** The chain's block explorer page of `txid`; null when the chain names no explorer. */
export function explorerTxUrl(chain: ChainRecord, txid: string): string | null {
  return explorerPageUrl(chain, `tx/${txid}`)
}
