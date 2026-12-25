import type { AssetId } from '@repo/wallet-core'
import { Card, ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import type { ScopedChain } from '@/api/modules/wallet'
import { CardLinkHead } from '@/app-screens/app/components/CardLinkHead'
import { FeedRow, feedItemKey } from '@/app-screens/app/screens/Home/components/FeedRow'
import { useActivityFeed } from '@/app-screens/app/screens/Home/hooks/use-activity-feed'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiSkeleton } from '@/ui/UiSkeleton'

// How many of the newest rows the card shows: the asset's page continues the same list.
const PREVIEW_SIZE = 3

type Props = {
  /** The network the asset is on, with the account. */
  scopedChain: ScopedChain
  /** The asset whose activity shows. */
  assetId: AssetId
}

/** The card's head: "Activity" and a chevron to the asset's page, on its activity. */
function ActivityHead({ assetId }: { assetId?: AssetId }) {
  const { t } = useTranslation()

  return (
    <CardLinkHead
      title={t('Activity')}
      hint={t('Opens all activity')}
      // While the asset is not read yet, the head is not a link.
      {...(assetId !== undefined && {
        href: { pathname: '/asset', params: { assetId, tab: 'activity' } },
      })}
    />
  )
}

/** The card while its asset is not read yet: its head and rows. */
export function ActivityPreviewSkeleton() {
  const { t } = useTranslation()

  return (
    <Card>
      <ActivityHead />
      <Card.Body className='pt-3'>
        <UiSkeleton label={t('Loading activity')} className='gap-0'>
          <UiSkeleton.Rows rows={PREVIEW_SIZE} prefix='icon' hasDescription />
        </UiSkeleton>
      </Card.Body>
    </Card>
  )
}

/**
 * One asset's newest activity in a card: what waits first, then the rest, newest first (each row
 * shows its own state). Its head leads to that asset's page on its whole activity (which also
 * lists what dapps hold), which continues the same rows in the same order. A row opens its page.
 */
export function ActivityPreview({ scopedChain, assetId }: Props) {
  const { t } = useTranslation()
  const feed = useActivityFeed(scopedChain.scope, assetId)

  const newest = [...feed.pending, ...feed.confirmed].slice(0, PREVIEW_SIZE)

  return (
    <Card>
      <ActivityHead assetId={assetId} />
      <Card.Body className='pt-3'>
        {(() => {
          if (newest.length === 0 && feed.status === 'loading') {
            return (
              <UiSkeleton label={t('Loading activity')} className='gap-0'>
                <UiSkeleton.Rows rows={PREVIEW_SIZE} prefix='icon' hasDescription />
              </UiSkeleton>
            )
          }

          if (newest.length === 0 && feed.status === 'failed') {
            return (
              <UiEmptyError
                title={t("Couldn't load activity")}
                onRetry={feed.retry}
                isRetrying={feed.isRetrying}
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
                  <FeedRow item={item} scope={scopedChain.scope} assetId={assetId} />
                </Fragment>
              ))}
            </ListGroup>
          )
        })()}
      </Card.Body>
    </Card>
  )
}
