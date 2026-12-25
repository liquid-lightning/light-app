import type { ReactNode } from 'react'

import { useActivityFeed } from '@/app-screens/app/screens/Home/hooks/use-activity-feed'
import {
  type FeedPlace,
  mergeFeeds,
  type PlaceFeed,
  type TokenFeed,
} from '@/app-screens/app/screens/Home/token-feed'
import type { Token } from '@/app-screens/app/screens/Home/tokens'

type Props = {
  token: Token
  children: (feed: TokenFeed) => ReactNode
}

/** A token's activity on every network that has or may have some, as one feed. */
export function TokenActivity({ token, children }: Props) {
  return (
    <PlaceFeeds places={token.places.filter(({ state }) => state !== 'none')}>
      {feeds => children(mergeFeeds(feeds))}
    </PlaceFeeds>
  )
}

/** Each network's feed, in the order given: one component reads one feed. */
function PlaceFeeds({
  places,
  children,
}: {
  places: readonly FeedPlace[]
  children: (feeds: readonly PlaceFeed[]) => ReactNode
}) {
  const [first, ...rest] = places

  if (!first) return children([])

  return (
    <OneFeed key={first.assetId} place={first}>
      {feed => <PlaceFeeds places={rest}>{others => children([feed, ...others])}</PlaceFeeds>}
    </OneFeed>
  )
}

function OneFeed({
  place,
  children,
}: {
  place: FeedPlace
  children: (feed: PlaceFeed) => ReactNode
}) {
  return children({ place, feed: useActivityFeed(place.scopedChain.scope, place.assetId) })
}
