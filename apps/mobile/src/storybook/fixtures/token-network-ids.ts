import type { AssetId, ChainId } from '@repo/wallet-core'
import { LIQUID_MAINNET_CHAIN_ID } from '@repo/wallet-rpc'

// The real one: the app's own list names it.
const LIQUID_USDT: AssetId = `${LIQUID_MAINNET_CHAIN_ID}/elip144:ce091c998b83c78bb71a632313ba3760f1763d9cfcffae02258ffa9865a37bd2`

/** The networks the stories have USDt on beside Liquid: the wallet has none of them yet. */
export const FUTURE_NETWORKS = [
  'Ethereum',
  'Arbitrum',
  'Base',
  'Solana',
  'Polygon',
  'Optimism',
  'BNB Chain',
] as const

const slugOf = (name: string) => name.toLowerCase().replaceAll(' ', '-')

/** A story network's id. */
export const networkIdOf = (name: string): ChainId =>
  name === 'Liquid' ? LIQUID_MAINNET_CHAIN_ID : `story:${slugOf(name)}`

/** USDt on a story network. */
export const tokenOn = (name: (typeof FUTURE_NETWORKS)[number] | 'Liquid'): AssetId =>
  name === 'Liquid'
    ? LIQUID_USDT
    : `${networkIdOf(name)}/elip144:${`${FUTURE_NETWORKS.indexOf(name) + 1}`.repeat(64)}`
