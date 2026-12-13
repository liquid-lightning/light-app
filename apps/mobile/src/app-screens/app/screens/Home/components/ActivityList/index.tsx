import type { ActivityEntry } from '@repo/wallet-core'
import { FlashList } from '@shopify/flash-list'
import { BottomSheet, type BottomSheetRef, Button, Spinner } from 'heroui-native'
import { type ReactElement, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { useActivityFeed } from '@/app-screens/app/screens/Home/hooks/use-activity-feed'
import { useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'
import { UiText } from '@/ui/UiText'

import { AssetEntryRow } from './components/AssetEntryRow'
import { EntryRow } from './components/EntryRow'
import { EntrySheetContent } from './components/EntrySheetContent'
import { useActivityDates } from './hooks/use-activity-dates'

type Item =
  | { type: 'section'; key: string; label: string }
  | { type: 'entry'; key: string; entry: ActivityEntry }
  | { type: 'element'; key: string; element: ReactElement }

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
 * The selected account's activity: what waits on the chain first, then
 * confirmed transactions by day, loading older pages on scroll. Pressing a
 * transaction opens its details. One asset's activity is told from that
 * asset's side: sent or received, with the pending state on the row.
 */
export function ActivityList({ rawAssetId, emptyDescription, header, leadingPending = [] }: Props) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { scope } = useHome()
  const { history, pending, confirmed } = useActivityFeed(scope, rawAssetId)
  const dates = useActivityDates()

  const sheetRef = useRef<BottomSheetRef>(null)
  const [selectedEntry, setSelectedEntry] = useState<ActivityEntry | null>(null)

  const openEntry = (entry: ActivityEntry) => {
    setSelectedEntry(entry)
    void sheetRef.current?.present()
  }

  const items: Item[] = []

  if (leadingPending.length > 0 || pending.length > 0) {
    items.push({ type: 'section', key: 'section-pending', label: t('Pending') })
    items.push(...leadingPending.map(row => ({ type: 'element' as const, ...row })))
    items.push(
      ...pending.map(entry => ({ type: 'entry' as const, key: `entry-${entry.txid}`, entry })),
    )
  }

  // The history arrives newest first, so each day is one run of entries.
  let currentDay: string | null = null

  for (const entry of confirmed) {
    const day = dates.day(entry.timestamp ?? 0)

    if (day !== currentDay) {
      items.push({ type: 'section', key: `section-${day}`, label: day })
      currentDay = day
    }

    items.push({ type: 'entry', key: `entry-${entry.txid}`, entry })
  }

  const loadMore = () => {
    if (history.hasNextPage && !history.isFetchingNextPage) void history.fetchNextPage()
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
    if (!history.isFetchingNextPage) return null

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

    const { entry } = item

    if (rawAssetId !== null) {
      return (
        <AssetEntryRow entry={entry} rawAssetId={rawAssetId} onPress={() => openEntry(entry)} />
      )
    }

    return <EntryRow entry={entry} onPress={() => openEntry(entry)} />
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
        onEndReached={loadMore}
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
