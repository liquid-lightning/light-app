import type { ScopedChain } from '@/api/modules/wallet'

import { type FeedItem, feedItemTime, type useActivityFeed } from './hooks/use-activity-feed'
import type { TokenPlace } from './tokens'

/** Where a feed's rows happened: the network, and the token's asset there. */
export type FeedPlace = Pick<TokenPlace, 'assetId'> & { scopedChain: ScopedChain }

/** One network's activity in a token. */
export type PlaceFeed = { place: FeedPlace; feed: ReturnType<typeof useActivityFeed> }

/** One row of a token's activity, with the network it happened on. */
export type TokenFeedItem = { place: FeedPlace; item: FeedItem }

/**
 * The oldest moment every network's activity is known back to. Rows older than that wait: a
 * network with more to load may still have one to put before them.
 */
function horizonOf(feeds: readonly PlaceFeed[]) {
  const ends = feeds.flatMap(({ feed }) => {
    const last = feed.confirmed.at(-1)

    return feed.hasNextPage && last ? [feedItemTime(last)] : []
  })

  return Math.max(...ends, -Infinity)
}

/** A token's activity as its lists show it. */
export type TokenFeed = ReturnType<typeof mergeFeeds>

/** A token's activity over its networks as one feed: what waits first, then newest first. */
export function mergeFeeds(feeds: readonly PlaceFeed[]) {
  const horizon = horizonOf(feeds)
  const rowsOf = ({ place, feed }: PlaceFeed, part: 'pending' | 'confirmed') =>
    feed[part].map((item): TokenFeedItem => ({ place, item }))
  const confirmed = feeds.flatMap(source => rowsOf(source, 'confirmed'))
  const unread = feeds.filter(({ feed }) => feed.status !== 'ready')

  return {
    /** `ready` once every network is: until then, no rows mean nothing yet. */
    status: ((): 'loading' | 'failed' | 'ready' => {
      if (unread.some(({ feed }) => feed.status === 'loading')) return 'loading'

      return unread.length > 0 ? 'failed' : 'ready'
    })(),
    retry: () => {
      for (const { feed } of unread) feed.retry()
    },
    isRetrying: unread.some(({ feed }) => feed.isRetrying),
    /** Only beside the wallet's rows: the wallet's own failure is the `status`. */
    lightningFailure:
      feeds.find(({ feed }) => feed.status === 'ready' && feed.lightningFailure)?.feed
        .lightningFailure ?? null,
    refresh: () => Promise.all(feeds.map(({ feed }) => feed.refresh())),
    isFetchingNextPage: feeds.some(({ feed }) => feed.isFetchingNextPage),
    /** Loads more where the rows shown end: the networks behind already reach further back. */
    fetchNextPage: () => {
      for (const { feed } of feeds) {
        const last = feed.confirmed.at(-1)

        if (!last || feedItemTime(last) >= horizon) feed.fetchNextPage()
      }
    },
    pending: feeds.flatMap(source => rowsOf(source, 'pending')),
    // One network's feed is in order already.
    confirmed:
      feeds.length === 1
        ? confirmed
        : confirmed
            .filter(({ item }) => feedItemTime(item) >= horizon)
            // The filter's own array.
            .sort((a, b) => feedItemTime(b.item) - feedItemTime(a.item)),
  }
}
