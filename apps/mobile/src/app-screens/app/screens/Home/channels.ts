import type { LightningChannel, Msat } from '@repo/wallet-core'

/** A channel that is not closed: opening, normal or closing, as light-app counts them. */
export function isLiveChannel(channel: LightningChannel) {
  return channel.state !== 'closed'
}

/** What the peer holds of a channel; unknown without its capacity. */
export function theirSideOf(channel: LightningChannel): Msat | null {
  return channel.total === null ? null : (BigInt(channel.total) - BigInt(channel.ours)).toString()
}
