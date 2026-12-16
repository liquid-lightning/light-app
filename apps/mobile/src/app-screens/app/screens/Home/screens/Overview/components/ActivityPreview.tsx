import type { ActivityEntry, AssetId } from '@repo/wallet-core'
import { Link } from 'expo-router'
import {
  BottomSheet,
  type BottomSheetRef,
  Button,
  Card,
  Chip,
  ListGroup,
  Separator,
  SkeletonGroup,
} from 'heroui-native'
import { Fragment, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ScopedChain } from '@/api/modules/wallet'
import { EntrySheetContent } from '@/app-screens/app/screens/Home/components/EntrySheetContent'
import { FeedRow, feedItemKey } from '@/app-screens/app/screens/Home/components/FeedRow'
import { useActivityFeed } from '@/app-screens/app/screens/Home/hooks/use-activity-feed'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiSkeleton } from '@/ui/UiSkeleton'

// How many of the newest rows the preview shows.
const PREVIEW_SIZE = 10
const SKELETON_ROWS = 3

type Props = {
  /** The network the asset is on, with the account. */
  scopedChain: ScopedChain
  /** The asset whose activity shows. */
  assetId: AssetId
}

/** The preview while its asset is not read yet: the card, its rows and its "Show all". */
export function ActivityPreviewSkeleton() {
  const { t } = useTranslation()

  return (
    <UiSkeleton label={t('Loading activity')} className='gap-0'>
      <Card>
        <Card.Header>
          <Card.Title>{t('Activity')}</Card.Title>
        </Card.Header>
        <Card.Body className='pt-3'>
          <UiSkeleton.Rows rows={SKELETON_ROWS} prefix='icon' hasDescription />
        </Card.Body>
        {/* As tall as the small "Show all" button. */}
        <Card.Footer className='items-center pt-3'>
          <SkeletonGroup.Item className='h-10 w-24 rounded-full' />
        </Card.Footer>
      </Card>
    </UiSkeleton>
  )
}

/**
 * One asset's newest activity in a card: what waits first, then the rest,
 * newest first, with how many of its rows wait in its header and "Show all"
 * leading to that asset's whole activity (which also lists what dapps hold).
 */
export function ActivityPreview({ scopedChain, assetId }: Props) {
  const { t } = useTranslation()
  const { history, pending, confirmed } = useActivityFeed(scopedChain.scope, assetId)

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
            if (history.data === undefined && history.isPending) {
              return (
                <UiSkeleton label={t('Loading activity')} className='gap-0'>
                  <UiSkeleton.Rows rows={SKELETON_ROWS} prefix='icon' hasDescription />
                </UiSkeleton>
              )
            }

            if (history.data === undefined && history.isError) {
              return (
                <UiEmptyError
                  title={t("Couldn't load activity")}
                  onRetry={() => void history.refetch()}
                  isRetrying={history.isFetching}
                />
              )
            }

            if (newest.length === 0) {
              return <UiEmptyNoData title={t('Transactions with this asset show here.')} />
            }

            return (
              <ListGroup variant='transparent'>
                {newest.map((item, index) => (
                  <Fragment key={feedItemKey(item)}>
                    {index > 0 && <Separator />}
                    <FeedRow
                      item={item}
                      scope={scopedChain.scope}
                      assetId={assetId}
                      onOpenEntry={openEntry}
                    />
                  </Fragment>
                ))}
              </ListGroup>
            )
          })()}
        </Card.Body>
        <Card.Footer className='items-center pt-3'>
          <Link href={{ pathname: '/activity', params: { assetId } }} asChild>
            <Button variant='ghost' size='sm'>
              <Button.Label>{t('Show all')}</Button.Label>
            </Button>
          </Link>
        </Card.Footer>
      </Card>
      <BottomSheet ref={sheetRef}>
        {selectedEntry && (
          <EntrySheetContent entry={selectedEntry} scopedChain={scopedChain} assetId={assetId} />
        )}
      </BottomSheet>
    </>
  )
}
