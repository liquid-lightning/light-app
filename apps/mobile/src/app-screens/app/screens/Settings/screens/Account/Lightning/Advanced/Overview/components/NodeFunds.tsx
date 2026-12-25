import type { LightningUtxo } from '@repo/wallet-core'
import type { UseQueryResult } from '@tanstack/react-query'
import { Card, ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { CardLinkHead } from '@/app-screens/app/components/CardLinkHead'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { AssetIcon } from '@/common/AssetIcon'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { groupUtxos } from '../../utxo-groups'

/** What the node holds on chain, an asset a row; the head leads to the outputs it is made of. */
export function NodeFunds({ utxos }: { utxos: UseQueryResult<LightningUtxo[]> }) {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()
  const { assetOf } = useLightningAssets(scope)
  const { format } = useMsatFormat()

  return (
    <Card>
      <CardLinkHead
        title={t('On node')}
        hint={t('Opens every output')}
        href={{
          pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/utxos',
          params: { accountGroupId: scope.accountGroupId, chainId: chain.id },
        }}
      />
      <Card.Body className='pt-3'>
        {(() => {
          if (!utxos.data && utxos.isError) {
            return (
              <UiEmptyError
                title={t("Couldn't load the outputs")}
                onRetry={() => void utxos.refetch()}
                isRetrying={utxos.isFetching}
              />
            )
          }

          if (!utxos.data) {
            return (
              <UiSkeleton label={t('Loading the outputs')} className='gap-0'>
                <UiSkeleton.Rows rows={2} prefix='avatar' hasDescription />
              </UiSkeleton>
            )
          }

          const groups = groupUtxos(
            utxos.data.filter(({ status }) => status !== 'spent'),
            assetId => assetOf(assetId).isNative,
          )

          if (groups.length === 0) return <UiEmptyNoData title={t('Nothing on your node yet.')} />

          return (
            <ListGroup variant='transparent'>
              {groups.map((group, index) => {
                const asset = assetOf(group.assetId)

                return (
                  <Fragment key={group.key}>
                    {index > 0 && <Separator />}
                    <ListGroup.Item>
                      <ListGroup.ItemPrefix>
                        <AssetIcon assetId={group.assetId} size={32} />
                      </ListGroup.ItemPrefix>
                      <ListGroup.ItemContent>
                        <ListGroup.ItemTitle numberOfLines={1}>
                          {group.isFeeBalance ? t('Fee balance') : asset.symbol}
                        </ListGroup.ItemTitle>
                        <ListGroup.ItemDescription>
                          {t('{{count}} UTXO', { count: group.utxos.length })}
                        </ListGroup.ItemDescription>
                      </ListGroup.ItemContent>
                      <ListGroup.ItemSuffix>
                        <UiText variant='title-small' className='tabular-nums'>
                          {format(group.total, asset)}
                        </UiText>
                      </ListGroup.ItemSuffix>
                    </ListGroup.Item>
                  </Fragment>
                )
              })}
            </ListGroup>
          )
        })()}
      </Card.Body>
    </Card>
  )
}
