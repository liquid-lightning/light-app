import type { ChainId } from '../../ChainRecord'

/** A Bitcoin chain's one asset, its own coin. */
export const BITCOIN_NATIVE_ASSET = {
  decimals: 8,
  name: 'Bitcoin',
  symbol: 'BTC',
} as const

/** The CAIP-19 id of the chain's coin: SLIP-44 coin type 0, Bitcoin's. */
export function bitcoinAssetId(chainId: ChainId): `${ChainId}/slip44:0` {
  return `${chainId}/slip44:0`
}
