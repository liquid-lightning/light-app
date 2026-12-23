import type { AssetId } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { Card, ListGroup, PressableFeedback, Separator } from 'heroui-native'
import { ChevronRightIcon } from 'lucide-react-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import type { ScopedChain } from '@/api/modules/wallet'
import { FeedRow, feedItemKey } from '@/app-screens/app/screens/Home/components/FeedRow'
import { useActivityFeed } from '@/app-screens/app/screens/Home/hooks/use-activity-feed'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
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
  const head = (
    <Card.Header className='flex-row items-center justify-between'>
      <Card.Title>{t('Activity')}</Card.Title>
      <UiLucideIcon as={ChevronRightIcon} size={18} className='text-muted' />
    </Card.Header>
  )

  // While the asset is not read yet, the head is not a link.
  if (assetId === undefined) return head

  return (
    <Link href={{ pathname: '/asset', params: { assetId, tab: 'activity' } }} asChild>
      <PressableFeedback accessibilityRole='link' accessibilityHint={t('Opens all activity')}>
        {head}
      </PressableFeedback>
    </Link>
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
  const { history, pending, confirmed } = useActivityFeed(scopedChain.scope, assetId)

  const newest = [...pending, ...confirmed].slice(0, PREVIEW_SIZE)

  return (
    <Card>
      <ActivityHead assetId={assetId} />
      <Card.Body className='pt-3'>
        {(() => {
          if (history.data === undefined && history.isPending) {
            return (
              <UiSkeleton label={t('Loading activity')} className='gap-0'>
                <UiSkeleton.Rows rows={PREVIEW_SIZE} prefix='icon' hasDescription />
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
