import type { LightningChannel, Msat } from '@repo/wallet-core'

/** What the peer holds of a channel; unknown without its capacity. */
export function theirSideOf(channel: LightningChannel): Msat | null {
  return channel.total === null ? null : (BigInt(channel.total) - BigInt(channel.ours)).toString()
}
