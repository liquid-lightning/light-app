import { useQuery } from '@tanstack/react-query'
import { ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { lightningQueries } from '@/api/modules/lightning'
import {
  SheetCopyCard,
  SheetDetailRow,
} from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { useLightningAssets } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import {
  RegionFailed,
  RegionLoading,
  SkeletonList,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/RegionStates'

/** What the node says about itself (light-app `NodeSheet`). */
export default function NodeInfo() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Node info')}>
      <NodeInfoView />
    </LightningScreen>
  )
}

function NodeInfoView() {
  const { t } = useTranslation()
  const { scope } = useHome()
  const node = useQuery(lightningQueries.node(scope))
  const assets = useLightningAssets(scope)
  const { format } = useMsatFormat()
  const nativeAsset = assets.native

  const refresh = () => Promise.all([node.refetch(), assets.providerAssets.refetch()])

  return (
    <PageFrame onRefresh={refresh}>
      {(() => {
        if ((!node.data && node.isError) || (!nativeAsset && assets.providerAssets.isError)) {
          return (
            <RegionFailed
              title={t("Couldn't load the node info")}
              description={t('Something went wrong while reading the node. Try again.')}
              onRetry={() => void refresh()}
            />
          )
        }
        if (!node.data || !nativeAsset) {
          return (
            <RegionLoading label={t('Loading the node info')}>
              <SkeletonList rows={1} hasDescription suffixLines={0} />
              <SkeletonList rows={7} />
              <SkeletonList rows={1} hasDescription suffixLines={0} />
            </RegionLoading>
          )
        }

        const info = node.data

        return (
          <>
            <SheetCopyCard
              label={t('Node ID')}
              value={info.id}
              copiedMessage={t('Node ID copied')}
            />
            <ListGroup>
              <SheetDetailRow label={t('Alias')} value={info.alias ?? '—'} />
              <SheetDetailRow label={t('Network')} value={info.network} />
              <SheetDetailRow label={t('Block height')} value={String(info.blockHeight)} />
              <SheetDetailRow label={t('Version')} value={info.version} />
              <SheetDetailRow label={t('Peers')} value={String(info.peers)} />
              <SheetDetailRow label={t('Active channels')} value={String(info.activeChannels)} />
              <SheetDetailRow
                label={t('Fees collected')}
                value={format(info.feesCollected, nativeAsset, { full: true })}
              />
            </ListGroup>
            {/* light-app's connect string: the id at the node's first address. */}
            <SheetCopyCard
              label={t('Connect string')}
              value={info.connectString}
              copiedMessage={t('Connect string copied')}
            />
          </>
        )
      })()}
    </PageFrame>
  )
}
