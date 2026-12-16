import { useQuery } from '@tanstack/react-query'
import { ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { lightningQueries } from '@/api/modules/lightning'
import { useLightningAssets } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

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
  const { scope } = useLightningRouteChain()
  const node = useQuery(lightningQueries.node(scope))
  const assets = useLightningAssets(scope)
  const { format } = useMsatFormat()
  const nativeAsset = assets.native

  const refresh = () => Promise.all([node.refetch(), assets.providerAssets.refetch()])

  return (
    <UiPage isKeyboardAware onRefresh={refresh}>
      {(() => {
        if ((!node.data && node.isError) || (!nativeAsset && assets.providerAssets.isError)) {
          return (
            <UiEmptyError
              title={t("Couldn't load the node info")}
              description={t('Something went wrong while reading the node. Try again.')}
              onRetry={() => void refresh()}
            />
          )
        }
        if (!node.data || !nativeAsset) {
          return (
            <UiSkeleton label={t('Loading the node info')}>
              <UiSkeleton.List rows={1} hasDescription suffixLines={0} />
              <UiSkeleton.List rows={7} />
              <UiSkeleton.List rows={1} hasDescription suffixLines={0} />
            </UiSkeleton>
          )
        }

        const info = node.data

        return (
          <>
            <CopyCard label={t('Node ID')} value={info.id} copiedMessage={t('Node ID copied')} />
            <ListGroup>
              <DetailRow label={t('Alias')} value={info.alias ?? '—'} />
              <DetailRow label={t('Network')} value={info.network} />
              <DetailRow label={t('Block height')} value={String(info.blockHeight)} />
              <DetailRow label={t('Version')} value={info.version} />
              <DetailRow label={t('Peers')} value={String(info.peers)} />
              <DetailRow label={t('Active channels')} value={String(info.activeChannels)} />
              <DetailRow
                label={t('Fees collected')}
                value={format(info.feesCollected, nativeAsset, { full: true })}
              />
            </ListGroup>
            {/* light-app's connect string: the id at the node's first address. */}
            <CopyCard
              label={t('Connect string')}
              value={info.connectString}
              copiedMessage={t('Connect string copied')}
            />
          </>
        )
      })()}
    </UiPage>
  )
}
