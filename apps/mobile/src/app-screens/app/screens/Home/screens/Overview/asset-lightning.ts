import {
  type AssetId,
  type Holding,
  isLiveChannel,
  type LightningChannel,
  type LightningChannelState,
  type LightningChannels,
} from '@repo/wallet-core'

import { positionOf } from '@/app-screens/app/screens/Home/holdings'

// The channel that speaks for an asset's: the furthest along of its live ones.
const STATE_ORDER = {
  normal: 0,
  opening: 1,
  closing: 2,
  closed: 3,
} satisfies Record<LightningChannelState, number>

/**
 * Whether the holding takes part in Lightning on its network: the node holds it, or is still
 * reading or failed to read what it holds (a node coming up has read nothing yet).
 */
export function hasLightningPart(holding: Holding) {
  return (
    positionOf(holding, 'lightning') !== undefined ||
    holding.pending.includes('lightning') ||
    holding.failed.includes('lightning')
  )
}

/** The node's live channels in `assetId`, active first, then opening, then closing. */
export function liveChannelsOf(channels: LightningChannels, assetId: AssetId): LightningChannel[] {
  return channels.open
    .filter(channel => channel.assetId === assetId && isLiveChannel(channel))
    .sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state])
}
