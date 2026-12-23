import type { AssetId } from '@repo/wallet-core'
import { FlashList } from '@shopify/flash-list'
import { useMutation } from '@tanstack/react-query'
import { Alert, Button, Separator, Spinner } from 'heroui-native'
import { type ReactElement, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshControl, View } from 'react-native'

import { type ScopedChain, useWalletSelection, walletMutations } from '@/api/modules/wallet'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { FeedRow, feedItemKey } from '@/app-screens/app/screens/Home/components/FeedRow'
import {
  type FeedItem,
  useActivityFeed,
} from '@/app-screens/app/screens/Home/hooks/use-activity-feed'
import { useActivityDates } from '@/common/use-activity-dates'
import { useAppPaddings } from '@/theme/utils'
import { UiCardSlice } from '@/ui/UiCardSlice'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

type Item =
  | { type: 'section'; key: string; label: string }
  | { type: 'feed'; key: string; item: FeedItem }
  | { type: 'element'; key: string; element: ReactElement }
  | { type: 'row'; key: string; element: ReactElement }

const toListItem = (item: FeedItem): Item => ({ type: 'feed', key: feedItemKey(item), item })

type Props = {
  /** The network the activity is on, with the account. */
  scopedChain: ScopedChain
  /** The asset whose activity shows. */
  assetId: AssetId
  /** The empty state's note, naming what would show here. */
  emptyDescription: string
  /** Rows the screen owns, listed first under "Pending". */
  leadingPending?: { key: string; element: ReactElement }[]
  /** Reads the screen's own rows again on a pull, beside the feed. */
  onRefresh?: () => Promise<unknown>
  /** Content above the rows that scrolls with them, such as the screen's head. */
  header?: ReactElement
}

/**
 * One asset's activity on its network: what waits first, then confirmed
 * transactions by day, loading older pages on scroll, with the asset's
 * Lightning payments and paid invoices once Lightning is on. Pressing a
 * row opens its page. Every row is
 * told from the asset's side: sent or received, with the pending state on it.
 */
export function ActivityList({
  scopedChain,
  assetId,
  emptyDescription,
  leadingPending = [],
  onRefresh,
  header,
}: Props) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const feed = useActivityFeed(scopedChain.scope, assetId)
  const { history, pending, confirmed, lightningFailure } = feed
  const dates = useActivityDates()
  const lightningErrorMessage = useLightningErrorMessage()

  const selection = useWalletSelection()
  const refreshHoldings = useMutation(walletMutations.refreshHoldings())
  // Only a pull spins, not background reads.
  const [isRefreshing, setIsRefreshing] = useState(false)

  // A pull syncs the wallet as Home's does, then reads the feed again.
  const refresh = () => {
    refreshHoldings.mutate(selection)
    setIsRefreshing(true)
    void Promise.all([feed.refresh(), onRefresh?.()]).finally(() => setIsRefreshing(false))
  }

  const items: Item[] = []

  // Only shown beside wallet rows: the wallet's own failure is the empty state.
  if (lightningFailure && history.data !== undefined) {
    items.push({
      type: 'element',
      key: 'lightning-failure',
      element: (
        <Alert status='danger' className='mt-4'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t("Couldn't load Lightning activity")}</Alert.Title>
            <Alert.Description>
              {lightningErrorMessage.ofError(lightningFailure.error, t('Try again in a moment.'))}
            </Alert.Description>
          </Alert.Content>
          <Button size='sm' variant='secondary' onPress={lightningFailure.retry}>
            {t('Try again')}
          </Button>
        </Alert>
      ),
    })
  }

  if (leadingPending.length > 0 || pending.length > 0) {
    items.push({ type: 'section', key: 'section-pending', label: t('Pending') })
    items.push(...leadingPending.map(row => ({ type: 'row' as const, ...row })))
    items.push(...pending.map(toListItem))
  }

  // The wallet's history loads and fails on its own, also under rows the
  // screen or the pending transactions already list.
  const historyRegion = (() => {
    if (history.data !== undefined) return null

    if (history.isPending) {
      return (
        // A day's label over its card of rows, as the confirmed rows draw them.
        <UiSkeleton label={t('Loading activity')} className='gap-0'>
          <View className='pt-4 pb-2'>
            <UiSkeleton.Line className='w-24' />
          </View>
          <UiCardSlice isFirst isLast>
            <UiSkeleton.Rows rows={8} prefix='icon' hasDescription suffixLines={2} hasSeparators />
          </UiCardSlice>
        </UiSkeleton>
      )
    }

    if (history.isError) {
      return (
        <UiEmptyError
          title={t("Couldn't load activity")}
          description={t('Try again in a moment.')}
          onRetry={() => void history.refetch()}
          isRetrying={history.isFetching}
        />
      )
    }

    return null
  })()

  if (historyRegion) {
    items.push({ type: 'element', key: 'history-region', element: historyRegion })
  }

  // The feed arrives newest first, so each day is one run of rows.
  let currentDay: string | null = null

  for (const feedItem of confirmed) {
    const day = dates.day(
      feedItem.source === 'wallet' ? (feedItem.entry.timestamp ?? 0) * 1000 : feedItem.item.at,
    )

    if (day !== currentDay) {
      items.push({ type: 'section', key: `section-${day}`, label: day })
      currentDay = day
    }

    items.push(toListItem(feedItem))
  }

  const emptyState = <UiEmptyNoData title={t('No activity yet')} description={emptyDescription} />

  const footer = (() => {
    if (!feed.isFetchingNextPage) return null

    return (
      <View className='items-center py-4'>
        <Spinner accessibilityLabel={t('Loading activity')} />
      </View>
    )
  })()

  // FlashList's items are flat, so each row draws its part of its section's card, as Home's
  // Activity card: the first and last round it, separators between.
  const renderItem = ({ item, index }: { item: Item; index: number }) => {
    if (item.type === 'section') {
      return (
        <UiText variant='title-small' className='text-muted pt-4 pb-2'>
          {item.label}
        </UiText>
      )
    }

    if (item.type === 'element') return item.element

    // A row of a section's card is a feed item or one of the screen's own rows.
    const previous = items[index - 1]?.type
    const next = items[index + 1]?.type
    const isFirst = previous !== 'feed' && previous !== 'row'
    const isLast = next !== 'feed' && next !== 'row'

    const row = (() => {
      if (item.type === 'row') return item.element

      return <FeedRow item={item.item} scope={scopedChain.scope} assetId={assetId} />
    })()

    return (
      <UiCardSlice isFirst={isFirst} isLast={isLast}>
        {!isFirst && <Separator />}
        {row}
      </UiCardSlice>
    )
  }

  return (
    <FlashList
      data={items}
      keyExtractor={item => item.key}
      getItemType={item => (item.type === 'feed' ? item.item.source : item.type)}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListEmptyComponent={emptyState}
      ListFooterComponent={footer}
      onEndReached={feed.fetchNextPage}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing || refreshHoldings.isPending}
          onRefresh={refresh}
        />
      }
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={{
        paddingHorizontal: appPaddings.left,
        paddingBottom: appPaddings.left,
      }}
    />
  )
}
