import type { ActivityEntry, LightningActivityItem } from '@repo/wallet-core'
import { FlashList } from '@shopify/flash-list'
import { BottomSheet, type BottomSheetRef, Button, Spinner } from 'heroui-native'
import { ZapOffIcon } from 'lucide-react-native'
import { type ReactElement, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'
import {
  type FeedItem,
  useActivityFeed,
} from '@/app-screens/app/screens/Home/hooks/use-activity-feed'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'
import { useAppPaddings } from '@/theme/utils'
import { UiAlert, UiAlertDescription, UiAlertTitle } from '@/ui/UiAlert'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'
import { UiText } from '@/ui/UiText'

import { AssetEntryRow } from './components/AssetEntryRow'
import { EntryRow } from './components/EntryRow'
import { EntrySheetContent } from './components/EntrySheetContent'
import { LightningRow } from './components/LightningRow'

type Item =
  | { type: 'section'; key: string; label: string }
  | { type: 'entry'; key: string; entry: ActivityEntry }
  | { type: 'lightning'; key: string; item: LightningActivityItem }
  | { type: 'element'; key: string; element: ReactElement }

// A payment and an invoice may share a payment hash; wallet txids are their own namespace.
function toListItem(feedItem: FeedItem): Item {
  if (feedItem.source === 'wallet') {
    return { type: 'entry', key: `entry-${feedItem.entry.txid}`, entry: feedItem.entry }
  }

  const { item } = feedItem
  const key =
    item.kind === 'payment'
      ? `payment-${item.detail.paymentHash}`
      : `invoice-${item.invoice.paymentHash}`

  return { type: 'lightning', key, item }
}

type Props = {
  /** One asset's activity, or every asset's (`null`). */
  rawAssetId: string | null
  /** The empty state's note, naming what would show here. */
  emptyDescription: string
  /** Scrolls with the list, above the activity. */
  header?: ReactElement
  /** Rows the screen owns, listed first under "Pending". */
  leadingPending?: { key: string; element: ReactElement }[]
}

/**
 * The selected account's activity: what waits first, then confirmed
 * transactions by day, loading older pages on scroll. Every asset's activity
 * mixes in Lightning payments and paid invoices once Lightning is on, each
 * row naming its rail. Pressing a transaction opens its details; a Lightning
 * row opens its page. One asset's activity is told from that asset's side:
 * sent or received, with the pending state on the row.
 */
export function ActivityList({ rawAssetId, emptyDescription, header, leadingPending = [] }: Props) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { scope } = useHome()
  const feed = useActivityFeed(scope, rawAssetId)
  const { history, pending, confirmed, lightningFailure } = feed
  const dates = useActivityDates()
  const lightningErrorMessage = useLightningErrorMessage()

  const sheetRef = useRef<BottomSheetRef>(null)
  const [selectedEntry, setSelectedEntry] = useState<ActivityEntry | null>(null)

  const openEntry = (entry: ActivityEntry) => {
    setSelectedEntry(entry)
    void sheetRef.current?.present()
  }

  const items: Item[] = []

  // Only shown beside wallet rows: the wallet's own failure is the empty state.
  if (lightningFailure && history.data !== undefined) {
    items.push({
      type: 'element',
      key: 'lightning-failure',
      element: (
        <UiAlert icon={ZapOffIcon} variant='destructive' className='mt-4'>
          <UiAlertTitle>{t("Couldn't load Lightning activity")}</UiAlertTitle>
          <UiAlertDescription>
            {lightningErrorMessage.ofError(lightningFailure.error, t('Try again in a moment.'))}
          </UiAlertDescription>
          <Button
            size='sm'
            variant='secondary'
            className='mb-2 self-start'
            onPress={lightningFailure.retry}
          >
            {t('Try again')}
          </Button>
        </UiAlert>
      ),
    })
  }

  if (leadingPending.length > 0 || pending.length > 0) {
    items.push({ type: 'section', key: 'section-pending', label: t('Pending') })
    items.push(...leadingPending.map(row => ({ type: 'element' as const, ...row })))
    items.push(...pending.map(toListItem))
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

  const status = (() => {
    if (history.isPending) {
      return (
        <View className='items-center py-10'>
          <Spinner accessibilityLabel={t('Loading activity')} />
        </View>
      )
    }

    if (history.data === undefined && history.isError) {
      return (
        <UiEmpty>
          <UiEmptyHeader>
            <UiEmptyTitle>{t("Couldn't load activity")}</UiEmptyTitle>
            <UiEmptyDescription>{t('Try again in a moment.')}</UiEmptyDescription>
          </UiEmptyHeader>
          <Button variant='secondary' onPress={() => void history.refetch()}>
            {t('Try again')}
          </Button>
        </UiEmpty>
      )
    }

    return (
      <UiEmpty>
        <UiEmptyHeader>
          <UiEmptyTitle>{t('No activity yet')}</UiEmptyTitle>
          <UiEmptyDescription>{emptyDescription}</UiEmptyDescription>
        </UiEmptyHeader>
      </UiEmpty>
    )
  })()

  const footer = (() => {
    if (!feed.isFetchingNextPage) return null

    return (
      <View className='items-center py-4'>
        <Spinner accessibilityLabel={t('Loading activity')} />
      </View>
    )
  })()

  const renderItem = ({ item }: { item: Item }) => {
    if (item.type === 'section') {
      return (
        <UiText variant='title-small' className='text-muted pt-4 pb-1'>
          {item.label}
        </UiText>
      )
    }

    if (item.type === 'element') return item.element
    if (item.type === 'lightning') return <LightningRow item={item.item} />

    const { entry } = item

    if (rawAssetId !== null) {
      return (
        <AssetEntryRow entry={entry} rawAssetId={rawAssetId} onPress={() => openEntry(entry)} />
      )
    }

    return (
      <EntryRow entry={entry} showsRail={feed.showsLightning} onPress={() => openEntry(entry)} />
    )
  }

  return (
    <>
      <FlashList
        data={items}
        keyExtractor={item => item.key}
        getItemType={item => item.type}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={status}
        ListFooterComponent={footer}
        onEndReached={feed.fetchNextPage}
        contentInsetAdjustmentBehavior='automatic'
        contentContainerStyle={{
          paddingHorizontal: appPaddings.left,
          paddingBottom: appPaddings.left,
        }}
      />
      <BottomSheet ref={sheetRef}>
        {selectedEntry && <EntrySheetContent entry={selectedEntry} rawAssetId={rawAssetId} />}
      </BottomSheet>
    </>
  )
}
