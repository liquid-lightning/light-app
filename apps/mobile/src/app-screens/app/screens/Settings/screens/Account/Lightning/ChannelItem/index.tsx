import type { LightningChannel } from '@repo/wallet-core'
import { useLocalSearchParams } from 'expo-router'
import { ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ChannelPage } from '@/app-screens/app/components/ChannelPage'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { theirSideOf } from '@/app-screens/app/screens/Settings/screens/Account/Lightning/their-side'
import { explorerTxUrl, shownAssetId } from '@/common/chain-families'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import { ExplorerButton } from '@/common/ExplorerButton'
import { type MsatDisplayAsset, useMsatFormat } from '@/common/lightning/use-msat-format'

/**
 * One channel with what the node says of it (light-app `ChannelDetailSheet`,
 * `SheetHost.kt:1866-1950`): the same page Home opens, and the node's own facts under it.
 */
export default function ChannelItem() {
  const { channelId } =
    useLocalSearchParams<'/settings/account/[accountGroupId]/lightning/[chainId]/channels/[channelId]'>()
  const { scope } = useLightningRouteChain()

  return (
    <ChannelPage
      id={channelId}
      exitHref={{
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]',
        params: { accountGroupId: scope.accountGroupId, chainId: scope.chainId },
      }}
      renderNodeFacts={(channel, asset) => <NodeFacts channel={channel} asset={asset} />}
    />
  )
}

function NodeFacts({ channel, asset }: { channel: LightningChannel; asset: MsatDisplayAsset }) {
  const { t } = useTranslation()
  const { chain } = useLightningRouteChain()
  const { format } = useMsatFormat()

  // Native amounts keep their msat, as light-app's `amountFull`.
  const full = { full: asset.isNative }
  const fundingUrl = channel.fundingTxid && explorerTxUrl(chain, channel.fundingTxid)

  return (
    <View className='gap-6'>
      <ListGroup>
        <DetailRow label={t('State')} value={channel.providerState} />
        <DetailRow label={t('Connected')} value={channel.peerConnected ? t('Yes') : t('No')} />
        <DetailRow label={t('Ours')} value={format(channel.ours, asset, full)} />
        <DetailRow label={t('Theirs')} value={format(theirSideOf(channel), asset, full)} />
        {channel.feeBase !== null && (
          <DetailRow label={t('Fee base')} value={format(channel.feeBase, asset, full)} />
        )}
        {channel.feePpm !== null && (
          <DetailRow label={t('Fee ppm')} value={String(channel.feePpm)} />
        )}
        <DetailRow label={t('Opener')} value={channel.opener === 'local' ? t('You') : t('Peer')} />
        {channel.isPrivate !== null && (
          <DetailRow label={t('Announced')} value={channel.isPrivate ? t('No') : t('Yes')} />
        )}
      </ListGroup>

      <CopyCard label={t('Peer')} value={channel.peerId} copiedMessage={t('Peer copied')} />
      {channel.shortChannelId && (
        <CopyCard
          label={t('Short channel ID')}
          value={channel.shortChannelId}
          copiedMessage={t('Short channel ID copied')}
        />
      )}
      {!asset.isNative && (
        <CopyCard
          label={t('Asset')}
          value={t('{{symbol}} · {{id}}', {
            symbol: asset.symbol,
            id: shownAssetId(chain, channel.assetId) ?? channel.assetId,
          })}
          copiedMessage={t('Asset ID copied')}
        />
      )}
      {fundingUrl && <ExplorerButton label={t('View on explorer')} url={fundingUrl} />}
    </View>
  )
}
