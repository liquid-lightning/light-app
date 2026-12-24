import type {
  AssetId,
  LightningChannel,
  LightningChannels,
  LightningOperation,
  LightningScope,
} from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'

/** One of an asset's channels, from the first step of its opening to the last of its closing. */
export type ChannelRow = {
  /** The channel's id, or its opening's until the node lists it. */
  id: string
  /** Its place among the asset's channels in the order they opened: "Channel 2". */
  number: number
  /** Null until the node lists it. */
  channel: LightningChannel | null
  /** Its opening or closing while that is under way or stopped. */
  operation: LightningOperation | null
}

/** Whether the operation still moves a channel's money, or waits for the owner to decide. */
const isOpenEnded = ({ kind, status }: LightningOperation) =>
  status !== 'done' && (kind === 'open-channel' || kind === 'close-channel')

/**
 * The asset's channels in the order they opened. A closed channel stays while its closing still
 * moves its money; the node keeps listing closed ones for a while, which show no more.
 */
export function channelRowsOf(
  channels: LightningChannels,
  operations: LightningOperation[],
  assetId: AssetId,
): ChannelRow[] {
  const active = operations.filter(
    operation => operation.assetId === assetId && isOpenEnded(operation),
  )
  const listed = channels.open.flatMap(channel => {
    if (channel.assetId !== assetId) return []

    const operation = active.find(({ channelId }) => channelId === channel.id) ?? null

    return channel.state === 'closed' && !operation ? [] : [{ channel, id: channel.id, operation }]
  })
  const listedIds = new Set(listed.map(({ id }) => id))
  const unlisted = active
    .filter(({ channelId }) => channelId === null || !listedIds.has(channelId))
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(operation => ({ channel: null, id: operation.id, operation }))

  return [...listed, ...unlisted].map((row, index) => ({ ...row, number: index + 1 }))
}

/**
 * The asset's channels as rows, the node's list joined with the operations moving them. The list
 * is read while the node runs (`isRunning`); the last one read stays while it does not.
 */
export function useChannelRows(scope: LightningScope, assetId: AssetId, isRunning: boolean) {
  const channels = useQuery({ ...lightningQueries.channels(scope), enabled: isRunning })
  const operations = useQuery(lightningQueries.operations(scope))
  const isRead = channels.data !== undefined && operations.data !== undefined

  return {
    /** Undefined until both are read. */
    rows: isRead ? channelRowsOf(channels.data, operations.data, assetId) : undefined,
    isError: !isRead && (channels.isError || operations.isError),
    isFetching: channels.isFetching || operations.isFetching,
    refetch: () => Promise.all([isRunning && channels.refetch(), operations.refetch()]),
  }
}
