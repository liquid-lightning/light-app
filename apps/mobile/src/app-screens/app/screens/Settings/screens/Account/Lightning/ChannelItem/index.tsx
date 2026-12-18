import { type CloseChannelResult, type LightningChannel } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router'
import { Alert, Button, ListGroup, SkeletonGroup } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { DangerConfirmDialog } from '@/app-screens/app/components/DangerConfirmDialog'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { LightningScreen } from '@/app-screens/app/components/LightningScreen'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { theirSideOf } from '@/app-screens/app/screens/Settings/screens/Account/Lightning/their-side'
import { explorerTxUrl, shownAssetId } from '@/common/chain-families'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import { ExplorerButton } from '@/common/ExplorerButton'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { type MsatDisplayAsset, useMsatFormat } from '@/common/lightning/use-msat-format'
import UiButtonPending from '@/ui/UiButton/pending'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { ChannelStateChip } from '../../../../../../components/ChannelStateChip'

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
  const { channelId } =
    useLocalSearchParams<'/settings/account/[accountGroupId]/lightning/[chainId]/channels/[channelId]'>()
  const { scope } = useLightningRouteChain()
  const assets = useLightningAssets(scope)
  const channels = useQuery(lightningQueries.channels(scope))
  const channel = channels.data?.open.find(candidate => candidate.id === channelId)

  const refresh = () => Promise.all([channels.refetch(), assets.providerAssets.refetch()])

  if (channels.data && !channel)
    return (
      <Redirect
        href={{
          pathname: '/settings/account/[accountGroupId]/lightning/[chainId]',
          params: { accountGroupId: scope.accountGroupId, chainId: scope.chainId },
        }}
      />
    )

  return (
    <UiPage isKeyboardAware onRefresh={refresh}>
      {(() => {
        if (!channel) {
          if (channels.isError) {
            return (
              <UiEmptyError
                title={t("Couldn't load your channels.")}
                description={t('Something went wrong while reading the node. Try again.')}
                onRetry={() => void refresh()}
              />
            )
          }

          return (
            <UiSkeleton label={t('Loading')}>
              <View className='items-center gap-1'>
                <SkeletonGroup.Item className='h-8 w-40 rounded-lg' />
                <UiSkeleton.Line className='w-48' isSmall />
                <SkeletonGroup.Item className='h-6 w-20 rounded-full' />
              </View>
              <UiSkeleton.List rows={8} />
              <UiSkeleton.List rows={1} hasDescription suffixLines={0} />
              <UiSkeleton.List rows={1} hasDescription suffixLines={0} />
            </UiSkeleton>
          )
        }

        // A channel in an asset the provider does not list shows by its id, in base units.
        return <ChannelDetail channel={channel} asset={assets.assetOf(channel.assetId)} />
      })()}
    </UiPage>
  )
}

type DetailProps = {
  channel: LightningChannel
  asset: MsatDisplayAsset
}

function ChannelDetail({ channel, asset }: DetailProps) {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()
  const { format } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()
  const close = useMutation(lightningMutations.closeChannel(scope))
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [closed, setClosed] = useState<CloseChannelResult | null>(null)

  // Native amounts keep their msat, as light-app's `amountFull`.
  const full = { full: asset.isNative }
  const theirs = theirSideOf(channel)
  const canClose = channel.state === 'opening' || channel.state === 'normal'
  const fundingUrl = channel.fundingTxid && explorerTxUrl(chain, channel.fundingTxid)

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
        <DetailRow label={t('State')} value={channel.providerState} />
        <DetailRow label={t('Connected')} value={channel.peerConnected ? t('Yes') : t('No')} />
        <DetailRow label={t('Capacity')} value={format(channel.total, asset, full)} />
        <DetailRow label={t('Ours')} value={format(channel.ours, asset, full)} />
        <DetailRow label={t('Theirs')} value={format(theirs, asset, full)} />
        <DetailRow label={t('Spendable')} value={format(channel.spendable, asset, full)} />
        <DetailRow label={t('Receivable')} value={format(channel.receivable, asset, full)} />
        {channel.ourReserve !== null && (
          <DetailRow label={t('Our reserve')} value={format(channel.ourReserve, asset, full)} />
        )}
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
      {channel.fundingTxid && (
        <CopyCard
          label={t('Funding transaction')}
          value={channel.fundingTxid}
          copiedMessage={t('Transaction ID copied')}
        />
      )}
      {fundingUrl && <ExplorerButton label={t('View on explorer')} url={fundingUrl} />}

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
          pendingLabel={t('Closing…')}
          onPress={() => setIsConfirmOpen(true)}
        >
          {t('Close channel')}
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
