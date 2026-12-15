import type { ActivityEntry } from '@repo/wallet-core'
import { Link } from 'expo-router'
import {
  BottomSheet,
  type BottomSheetRef,
  Button,
  Card,
  Chip,
  ListGroup,
  Separator,
  Skeleton,
} from 'heroui-native'
import { Fragment, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { EntrySheetContent } from '@/app-screens/app/screens/Home/components/EntrySheetContent'
import { FeedRow, feedItemKey } from '@/app-screens/app/screens/Home/components/FeedRow'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { useActivityFeed } from '@/app-screens/app/screens/Home/hooks/use-activity-feed'
import { UiText } from '@/ui/UiText'

// How many of the newest rows the preview shows.
const PREVIEW_SIZE = 10
const SKELETON_ROWS = 3

type Props = {
  /** The asset whose activity shows. */
  rawAssetId: string
}

/**
 * One asset's newest activity in a card: what waits first, then the rest,
 * newest first, with how many of its rows wait in its header and "Show all"
 * leading to that asset's whole activity (which also lists what dapps hold).
 */
export function ActivityPreview({ rawAssetId }: Props) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const { history, pending, confirmed, showsLightning } = useActivityFeed(scope, rawAssetId)

  const sheetRef = useRef<BottomSheetRef>(null)
  const [selectedEntry, setSelectedEntry] = useState<ActivityEntry | null>(null)

  const newest = [...pending, ...confirmed].slice(0, PREVIEW_SIZE)

  const openEntry = (entry: ActivityEntry) => {
    setSelectedEntry(entry)
    void sheetRef.current?.present()
  }

  return (
    <>
      <Card>
        <Card.Header className='flex-row items-center justify-between gap-2'>
          <Card.Title>{t('Activity')}</Card.Title>
          {pending.length > 0 && (
            <Chip
              size='sm'
              color='warning'
              accessibilityLabel={t('{{count}} pending', { count: pending.length })}
            >
              {String(pending.length)}
            </Chip>
          )}
        </Card.Header>
        <Card.Body className='pt-3'>
          {(() => {
            if (history.isPending) {
              return (
                <View className='gap-3' accessibilityLabel={t('Loading activity')}>
                  {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                    <Skeleton key={index} className='h-12 rounded-lg' />
                  ))}
                </View>
              )
            }

            if (history.data === undefined && history.isError) {
              return (
                <View className='items-start gap-2'>
                  <UiText variant='body-medium' className='text-muted'>
                    {t("Couldn't load activity")}
                  </UiText>
                  <Button variant='secondary' size='sm' onPress={() => void history.refetch()}>
                    {t('Try again')}
                  </Button>
                </View>
              )
            }

            if (newest.length === 0) {
              return (
                <UiText variant='body-medium' className='text-muted'>
                  {t('Transactions with this asset show here.')}
                </UiText>
              )
            }

            return (
              <ListGroup variant='transparent'>
                {newest.map((item, index) => (
                  <Fragment key={feedItemKey(item)}>
                    {index > 0 && <Separator />}
                    <FeedRow
                      item={item}
                      rawAssetId={rawAssetId}
                      showsRail={showsLightning}
                      onOpenEntry={openEntry}
                    />
                  </Fragment>
                ))}
              </ListGroup>
            )
          })()}
        </Card.Body>
        <Card.Footer className='items-center pt-3'>
          <Link href={{ pathname: '/activity', params: { assetId: rawAssetId } }} asChild>
            <Button variant='ghost' size='sm'>
              <Button.Label>{t('Show all')}</Button.Label>
            </Button>
          </Link>
        </Card.Footer>
      </Card>
      <BottomSheet ref={sheetRef}>
        {selectedEntry && <EntrySheetContent entry={selectedEntry} rawAssetId={rawAssetId} />}
      </BottomSheet>
    </>
  )
}
