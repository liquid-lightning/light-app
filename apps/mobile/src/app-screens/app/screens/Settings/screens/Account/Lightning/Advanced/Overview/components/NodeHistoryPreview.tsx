import type { LightningNodeHistoryEntry } from '@repo/wallet-core'
import type { UseQueryResult } from '@tanstack/react-query'
import { Card, ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { CardLinkHead } from '@/app-screens/app/components/CardLinkHead'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { NodeHistoryRow } from '../../components/NodeHistoryRow'

// How many of the newest rows the card shows: its page continues the same list.
const PREVIEW_SIZE = 3

/** The node's newest transactions, as Home previews an asset's activity. */
export function NodeHistoryPreview({
  history,
}: {
  history: UseQueryResult<LightningNodeHistoryEntry[]>
}) {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()

  return (
    <Card>
      <CardLinkHead
        title={t('Node history')}
        hint={t('Opens all activity')}
        href={{
          pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/history',
          params: { accountGroupId: scope.accountGroupId, chainId: chain.id },
        }}
      />
      <Card.Body className='pt-3'>
        {(() => {
          if (!history.data && history.isError) {
            return (
              <UiEmptyError
                title={t("Couldn't load the node's transactions")}
                onRetry={() => void history.refetch()}
                isRetrying={history.isFetching}
              />
            )
          }

          if (!history.data) {
            return (
              <UiSkeleton label={t("Loading the node's transactions")} className='gap-0'>
                <UiSkeleton.Rows rows={PREVIEW_SIZE} prefix='icon' hasDescription />
              </UiSkeleton>
            )
          }

          if (history.data.length === 0) {
            return <UiEmptyNoData title={t('No on-chain transactions yet.')} />
          }

          return (
            <ListGroup variant='transparent'>
              {history.data.slice(0, PREVIEW_SIZE).map((entry, index) => (
                <Fragment key={entry.transaction.txid}>
                  {index > 0 && <Separator />}
                  <NodeHistoryRow entry={entry} />
                </Fragment>
              ))}
            </ListGroup>
          )
        })()}
      </Card.Body>
    </Card>
  )
}
