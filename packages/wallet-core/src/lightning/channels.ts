import type { LightningChannel } from './contract'

/** A channel that is not closed: opening, normal or closing, as light-app counts them. */
export function isLiveChannel(channel: LightningChannel): boolean {
  return channel.state !== 'closed'
}
