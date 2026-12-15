import {
  type CloseChannelResult,
  type LightningChannel,
  liquidExplorerTxUrl,
} from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router'
import { Alert, Button, ListGroup, SkeletonGroup } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { DangerConfirmDialog } from '@/app-screens/app/components/DangerConfirmDialog'
import {
  SheetCopyCard,
  SheetDetailRow,
  SheetExplorerButton,
} from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { MutationErrorAlert } from '@/app-screens/app/screens/Home/components/MutationErrorAlert'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { theirSideOf } from '@/app-screens/app/screens/Home/lightning/channels'
import { useLightningAssets } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import {
  type MsatDisplayAsset,
  useMsatFormat,
} from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import {
  RegionFailed,
  RegionLoading,
  SkeletonLine,
  SkeletonList,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/RegionStates'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

import { ChannelStateChip } from '../components/ChannelStateChip'

/** One channel's details and its close (light-app `ChannelDetailSheet`, `SheetHost.kt:1866-1950`). */
export default function ChannelItem() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Channel')}>
      <ChannelItemPage />
    </LightningScreen>
  )
}

function ChannelItemPage() {
  const { t } = useTranslation()
  const { channelId } = useLocalSearchParams<'/lightning/channels/[channelId]'>()
  const { scope } = useHome()
  const assets = useLightningAssets(scope)
  const channels = useQuery(lightningQueries.channels(scope))
  const channel = channels.data?.open.find(candidate => candidate.id === channelId)

  const refresh = () => Promise.all([channels.refetch(), assets.providerAssets.refetch()])

  if (channels.data && !channel) return <Redirect href='/lightning/channels' />

  return (
    <PageFrame onRefresh={refresh}>
      {(() => {
        if (!channel) {
          if (channels.isError) {
            return (
              <RegionFailed
                title={t("Couldn't load your channels.")}
                description={t('Something went wrong while reading the node. Try again.')}
                onRetry={() => void refresh()}
              />
            )
          }

          return (
            <RegionLoading label={t('Loading')}>
              <View className='items-center gap-1'>
                <SkeletonGroup.Item className='h-8 w-40 rounded-lg' />
                <SkeletonLine className='w-48' isSmall />
                <SkeletonGroup.Item className='h-6 w-20 rounded-full' />
              </View>
              <SkeletonList rows={8} />
              <SkeletonList rows={1} hasDescription suffixLines={0} />
              <SkeletonList rows={1} hasDescription suffixLines={0} />
            </RegionLoading>
          )
        }

        // A channel in an asset the provider does not list shows by its id, in base units.
        return <ChannelDetail channel={channel} asset={assets.assetOf(channel.rawAssetId)} />
      })()}
    </PageFrame>
  )
}

type DetailProps = {
  channel: LightningChannel
  asset: MsatDisplayAsset
}

function ChannelDetail({ channel, asset }: DetailProps) {
  const { t } = useTranslation()
  const { chain, scope } = useHome()
  const { format } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()
  const close = useMutation(lightningMutations.closeChannel(scope))
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [closed, setClosed] = useState<CloseChannelResult | null>(null)

  // Native amounts keep their msat, as light-app's `amountFull`.
  const full = { full: asset.isNative }
  const theirs = theirSideOf(channel)
  const canClose = channel.state === 'opening' || channel.state === 'normal'
  const fundingUrl = channel.fundingTxid && liquidExplorerTxUrl(chain, channel.fundingTxid)

  const closedMessages = {
    mutual: t('Close initiated: mutual'),
    unilateral: t('Close initiated: unilateral'),
    unopened: t('Close initiated: unopened'),
  } satisfies Record<CloseChannelResult['closeType'], string>

  const closeChannel = () =>
    close.mutate(channel.id, {
      onSuccess: result => setClosed(result),
      onSettled: () => setIsConfirmOpen(false),
    })

  return (
    <>
      <Stack.Screen options={{ title: channel.peerAlias || t('Channel') }} />
      <View className='items-center gap-1'>
        <UiText variant='headline-small'>{format(channel.spendable, asset)}</UiText>
        <UiText variant='body-small' className='text-muted'>
          {t('spendable of {{capacity}} capacity', {
            capacity: format(channel.total, asset),
          })}
        </UiText>
        <ChannelStateChip channel={channel} />
      </View>

      <ListGroup>
        <SheetDetailRow label={t('State')} value={channel.providerState} />
        <SheetDetailRow label={t('Connected')} value={channel.peerConnected ? t('Yes') : t('No')} />
        <SheetDetailRow label={t('Capacity')} value={format(channel.total, asset, full)} />
        <SheetDetailRow label={t('Ours')} value={format(channel.ours, asset, full)} />
        <SheetDetailRow label={t('Theirs')} value={format(theirs, asset, full)} />
        <SheetDetailRow label={t('Spendable')} value={format(channel.spendable, asset, full)} />
        <SheetDetailRow label={t('Receivable')} value={format(channel.receivable, asset, full)} />
        {channel.ourReserve !== null && (
          <SheetDetailRow
            label={t('Our reserve')}
            value={format(channel.ourReserve, asset, full)}
          />
        )}
        {channel.feeBase !== null && (
          <SheetDetailRow label={t('Fee base')} value={format(channel.feeBase, asset, full)} />
        )}
        {channel.feePpm !== null && (
          <SheetDetailRow label={t('Fee ppm')} value={String(channel.feePpm)} />
        )}
        <SheetDetailRow
          label={t('Opener')}
          value={channel.opener === 'local' ? t('You') : t('Peer')}
        />
        {channel.isPrivate !== null && (
          <SheetDetailRow label={t('Announced')} value={channel.isPrivate ? t('No') : t('Yes')} />
        )}
      </ListGroup>

      <SheetCopyCard label={t('Peer')} value={channel.peerId} copiedMessage={t('Peer copied')} />
      {channel.shortChannelId && (
        <SheetCopyCard
          label={t('Short channel ID')}
          value={channel.shortChannelId}
          copiedMessage={t('Short channel ID copied')}
        />
      )}
      {!asset.isNative && (
        <SheetCopyCard
          label={t('Asset')}
          value={t('{{symbol}} · {{id}}', { symbol: asset.symbol, id: channel.rawAssetId })}
          copiedMessage={t('Asset ID copied')}
        />
      )}
      {channel.fundingTxid && (
        <SheetCopyCard
          label={t('Funding transaction')}
          value={channel.fundingTxid}
          copiedMessage={t('Transaction ID copied')}
        />
      )}
      {fundingUrl && <SheetExplorerButton label={t('View on explorer')} url={fundingUrl} />}

      {closed && (
        <View className='gap-3'>
          <Alert status='success'>
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>{closedMessages[closed.closeType]}</Alert.Title>
            </Alert.Content>
          </Alert>
          <Button onPress={() => router.back()}>{t('Done')}</Button>
        </View>
      )}

      {!closed && close.error && (
        <MutationErrorAlert
          message={errorMessage.ofError(close.error, t("Couldn't close the channel. Try again."))}
        />
      )}

      {!closed && canClose && (
        <UiButtonPending
          variant='danger'
          isPending={close.isPending}
          isDisabled={close.isPending}
          onPress={() => setIsConfirmOpen(true)}
        >
          {close.isPending ? t('Closing…') : t('Close channel')}
        </UiButtonPending>
      )}

      <DangerConfirmDialog
        isOpen={isConfirmOpen}
        onOpenChange={setIsConfirmOpen}
        title={t('Close this channel?')}
        description={t(
          "It stops sending and receiving. Your side of it comes back to your node's on-chain wallet.",
        )}
        confirmLabel={t('Close channel')}
        pendingLabel={t('Closing…')}
        isPending={close.isPending}
        onConfirm={closeChannel}
      />
    </>
  )
}
