import type { LightningChannelState, Readiness } from './contract'

export type AssetReadinessInput = {
  channelStates: readonly LightningChannelState[]
  /**
   * Unconfirmed on-chain funds on the node for this asset. Until top-up moves exist, these are what
   * "arriving" means; confirmed funds waiting on the node do not count.
   */
  hasArrivingFunds: boolean
}

/** Earlier wins when one Lightning line stands for several assets. */
const READINESS_ORDER: readonly Readiness[] = [
  'ready',
  'opening-channel',
  'closing',
  'funds-arriving',
  'needs-funds',
]

/**
 * One asset's readiness from its normalised channel states and arriving funds: ready with a normal
 * channel; else opening, closing, then funds arriving, then nothing.
 */
export function assetReadiness({
  channelStates,
  hasArrivingFunds,
}: AssetReadinessInput): Readiness {
  if (channelStates.includes('normal')) return 'ready'
  if (channelStates.includes('opening')) return 'opening-channel'
  if (channelStates.includes('closing')) return 'closing'
  if (hasArrivingFunds) return 'funds-arriving'

  return 'needs-funds'
}

/** The readiness of a Lightning line holding assets of `perAsset` readiness. */
export function combinedReadiness(perAsset: readonly Readiness[]): Readiness {
  return READINESS_ORDER.find(readiness => perAsset.includes(readiness)) ?? 'needs-funds'
}
