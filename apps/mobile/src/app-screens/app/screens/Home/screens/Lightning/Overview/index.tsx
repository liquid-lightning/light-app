import { useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { ListGroup, Separator, Skeleton } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { isLiveChannel } from '@/app-screens/app/screens/Home/lightning/channels'
import { LightningAssetCard } from '@/app-screens/app/screens/Home/lightning/components/LightningAssetCard'
import { useLightningBalances } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-balances'
import { useMsatFormat } from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { RegionFailed } from '@/app-screens/app/screens/Home/screens/Lightning/components/RegionStates'
import { LightningCustodyLabel } from '@/common/Lightning/LightningCustodyLabel'
import { LightningStatusChip } from '@/common/Lightning/LightningStatusChip'
import { useLightningNodeStatus } from '@/common/Lightning/use-lightning-node-status'
import { UiText } from '@/ui/UiText'

/** The account's Lightning: its amounts per asset, then its channels, fee balance and advanced tools. */
export default function LightningOverview() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Lightning')}>
      <LightningOverviewPage />
    </LightningScreen>
  )
}

function LightningOverviewPage() {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const { scope } = useHome()
  const node = useLightningNodeStatus(scope)
  const balances = useLightningBalances(scope, true)
  const channels = useQuery(lightningQueries.channels(scope))
  const liveChannels = channels.data?.open.filter(isLiveChannel)

  const refresh = () => {
    node.reconnect()

    return Promise.all([balances.refetch(), channels.refetch()])
  }

  return (
    <PageFrame onRefresh={refresh}>
      <View className='flex-row items-center justify-between gap-3'>
        {node.status?.state === 'on' && (
          <LightningCustodyLabel custody={node.status.custody} className='shrink' />
        )}
        {node.status && <LightningStatusChip status={node.status} onReconnect={node.reconnect} />}
      </View>

      {(() => {
        const { rows, native } = balances

        if ((!rows || !native) && balances.isError) {
          return (
            <RegionFailed
              title={t("Couldn't load your Lightning balances.")}
              description={t('Pull down to try again.')}
              onRetry={() => void refresh()}
            />
          )
        }

        if (!rows || !native) {
          return (
            <View className='gap-4'>
              <Skeleton className='h-72 rounded-3xl' />
              <Skeleton className='h-72 rounded-3xl' />
            </View>
          )
        }

        return (
          <View className='gap-4'>
            {rows.map(row => (
              <LightningAssetCard
                key={row.rawAssetId}
                title={
                  row.asset.isNative
                    ? row.asset.symbol
                    : t('{{symbol}} · {{name}}', { symbol: row.asset.symbol, name: row.asset.name })
                }
                balance={row}
                nativeAsset={native}
              />
            ))}
          </View>
        )
      })()}

      <View className='gap-3'>
        <UiText variant='title-medium'>{t('Node')}</UiText>
        <ListGroup>
          <Link href='/lightning/channels' asChild>
            <ListGroup.Item>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Channels')}</ListGroup.ItemTitle>
                {liveChannels && (
                  <ListGroup.ItemDescription>
                    {t('{{count}} channel', { count: liveChannels.length })}
                  </ListGroup.ItemDescription>
                )}
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </ListGroup.Item>
          </Link>
          <Separator />
          <Link href='/lightning/fee-balance' asChild>
            <ListGroup.Item>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Fee balance')}</ListGroup.ItemTitle>
                {balances.native && (
                  <ListGroup.ItemDescription>
                    {format(balances.feeBalance ?? null, balances.native)}
                  </ListGroup.ItemDescription>
                )}
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </ListGroup.Item>
          </Link>
          <Separator />
          <Link href='/lightning/advanced' asChild>
            <ListGroup.Item>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Advanced')}</ListGroup.ItemTitle>
                <ListGroup.ItemDescription>
                  {t('Node wallet, invoices, UTXOs, history, route check, node info')}
                </ListGroup.ItemDescription>
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </ListGroup.Item>
          </Link>
        </ListGroup>
      </View>
    </PageFrame>
  )
}
