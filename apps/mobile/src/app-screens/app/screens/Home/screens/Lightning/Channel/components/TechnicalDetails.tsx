import type { ChainRecord, LightningChannel, Msat } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { explorerTxUrl, shownAssetId } from '@/common/chain-families'
import { CopyFactRow } from '@/common/CopyFactRow'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import { ExplorerButton } from '@/common/ExplorerButton'
import { type MsatDisplayAsset, useMsatFormat } from '@/common/lightning/use-msat-format'
import UiAccordionSection from '@/ui/UiAccordion/section'

type Props = {
  chain: ChainRecord
  channel: LightningChannel
  asset: MsatDisplayAsset
}

/** What the peer holds of a channel; unknown without its capacity. */
function theirSideOf(channel: LightningChannel): Msat | null {
  return channel.total === null ? null : (BigInt(channel.total) - BigInt(channel.ours)).toString()
}

/** What the node says of its channel (light-app `ChannelDetailSheet`, `SheetHost.kt:1866-1950`), folded. */
export function TechnicalDetails({ chain, channel, asset }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()

  // Native amounts keep their msat, as light-app's `amountFull`.
  const full = { full: asset.isNative }
  const fundingUrl = channel.fundingTxid && explorerTxUrl(chain, channel.fundingTxid)

  return (
    <UiAccordionSection isCard>
      <UiAccordionSection.Trigger title={t('Technical details')} />
      <UiAccordionSection.Content className='px-0'>
        <DetailList variant='transparent'>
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
          <DetailRow
            label={t('Opener')}
            value={channel.opener === 'local' ? t('You') : t('Peer')}
          />
          {channel.isPrivate !== null && (
            <DetailRow label={t('Announced')} value={channel.isPrivate ? t('No') : t('Yes')} />
          )}
          <CopyFactRow label={t('Peer')} value={channel.peerId} copiedMessage={t('Peer copied')} />
          {channel.shortChannelId !== null && (
            <CopyFactRow
              label={t('Short channel ID')}
              value={channel.shortChannelId}
              copiedMessage={t('Short channel ID copied')}
            />
          )}
          {!asset.isNative && (
            <CopyFactRow
              label={t('Asset')}
              value={shownAssetId(chain, channel.assetId) ?? channel.assetId}
              copiedMessage={t('Asset ID copied')}
            />
          )}
        </DetailList>
        {fundingUrl && (
          <View className='px-5'>
            <ExplorerButton label={t('View on explorer')} url={fundingUrl} />
          </View>
        )}
      </UiAccordionSection.Content>
    </UiAccordionSection>
  )
}
