import { isLiveChannel, type LightningChannel, type LightningScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Card, ListGroup, Separator, SkeletonGroup } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { ChannelStateChip } from '@/app-screens/app/components/ChannelStateChip'
import { useLightningNodeStatus } from '@/app-screens/app/hooks/use-lightning-node-status'
import { theirSideOf } from '@/app-screens/app/screens/Settings/screens/Account/Lightning/their-side'
import {
  type LightningDisplayAsset,
  useLightningAssets,
} from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { shortId } from '@/helpers/formatters'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import UiListGroupSection from '@/ui/UiListGroup/section'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { LiquidityBar } from './LiquidityBar'

type Props = { scope: LightningScope }

type AssetChannels = {
  assetId: string
  asset: LightningDisplayAsset | undefined
  channels: LightningChannel[]
}

/**
 * The node's channels on the network, grouped by asset (a channel carries one
 * asset), each group with its liquidity (light-app `ChannelsTab.kt`), and the
 * way to the node's advanced tools.
 */
export function LightningChannels({ scope }: Props) {
  const { t } = useTranslation()

  return (
    <>
      <ChannelGroups scope={scope} />
      <ListGroup>
        <Link
          href={{
            pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced',
            params: { accountGroupId: scope.accountGroupId, chainId: scope.chainId },
          }}
          asChild
        >
          <UiListGroupPressableItem>
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle>{t('Advanced')}</ListGroup.ItemTitle>
              <ListGroup.ItemDescription>
                {t('Node wallet, invoices, UTXOs, history, route check, node info')}
              </ListGroup.ItemDescription>
            </ListGroup.ItemContent>
            <ListGroup.ItemSuffix />
          </UiListGroupPressableItem>
        </Link>
      </ListGroup>
    </>
  )
}

function ChannelGroups({ scope }: Props) {
  const { t } = useTranslation()
  const isRunning = useLightningNodeStatus(scope).status?.state === 'on'
  const assets = useLightningAssets(scope)
  const channels = useQuery({ ...lightningQueries.channels(scope), enabled: isRunning })
  const native = assets.native

  // The node's status above already says why it is not running (its wait, or offline).
  if (!isRunning) return null

  if ((!channels.data && channels.isError) || (!native && assets.providerAssets.isError)) {
    return (
      <UiEmptyError
        title={t("Couldn't load your channels.")}
        description={t('Something went wrong while reading the node. Try again.')}
        onRetry={() => void Promise.all([channels.refetch(), assets.providerAssets.refetch()])}
      />
    )
  }

  if (!channels.data || !native) {
    return (
      <UiSkeleton label={t('Loading')}>
        <UiSkeleton.Line className='w-16' isSmall />
        <Card>
          <Card.Body className='gap-3'>
            <View className='flex-row gap-4'>
              {[0, 1].map(index => (
                <View key={index} className='flex-1 gap-0.5'>
                  <UiSkeleton.Line className='w-16' isSmall />
                  <SkeletonGroup.Item className='h-7 w-24 rounded-md' />
                </View>
              ))}
            </View>
            <SkeletonGroup.Item className='h-2 rounded-full' />
            <UiSkeleton.Line className='w-1/2' isSmall />
          </Card.Body>
        </Card>
        <UiSkeleton.List rows={3} hasDescription suffixLines={2} hasSeparators />
      </UiSkeleton>
    )
  }

  const { open } = channels.data

  if (open.length === 0) {
    return (
      <UiEmptyNoData
        title={t('No channels yet')}
        description={t("Open one from an asset's Lightning on Home.")}
      />
    )
  }

  return groupByAsset(open, native, assets.find).map(group => (
    <AssetChannelGroup key={group.assetId} group={group} scope={scope} />
  ))
}

/** The channels by asset: the native asset first, then the others in the node's order. */
function groupByAsset(
  channels: LightningChannel[],
  native: LightningDisplayAsset,
  find: (assetId: string) => LightningDisplayAsset | undefined,
): AssetChannels[] {
  const groups = new Map<string, AssetChannels>([
    [native.assetId, { assetId: native.assetId, asset: native, channels: [] }],
  ])

  for (const channel of channels) {
    const group = groups.get(channel.assetId)

    if (group) group.channels.push(channel)
    else {
      groups.set(channel.assetId, {
        assetId: channel.assetId,
        asset: find(channel.assetId),
        channels: [channel],
      })
    }
  }

  return [...groups.values()].filter(group => group.channels.length > 0)
}

function AssetChannelGroup({
  group: { assetId, asset, channels },
  scope,
}: Props & { group: AssetChannels }) {
  return (
    <View className='gap-3'>
      <UiListGroupSection title={asset?.symbol ?? shortId(assetId, 8)}>
        {channels.map((channel, index) => (
          <Fragment key={channel.id}>
            {index > 0 && <Separator />}
            <ChannelRow channel={channel} asset={asset} scope={scope} />
          </Fragment>
        ))}
      </UiListGroupSection>
      {asset && <LiquiditySummary channels={channels} asset={asset} />}
    </View>
  )
}

/** Outbound and inbound over the asset's live channels. */
function LiquiditySummary({
  channels,
  asset,
}: {
  channels: LightningChannel[]
  asset: LightningDisplayAsset
}) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const live = channels.filter(isLiveChannel)
  const sum = (amounts: (string | null)[]) =>
    amounts.reduce((total, amount) => total + BigInt(amount ?? 0), 0n)

  const outbound = sum(live.map(channel => channel.ours))
  const inbound = sum(live.map(theirSideOf))
  const capacity = sum(live.map(channel => channel.total))

  return (
    <Card>
      <Card.Body className='gap-3'>
        <View className='flex-row gap-4'>
          <View className='flex-1 gap-0.5'>
            <UiText variant='caption1' className='text-muted'>
              {t('Outbound')}
            </UiText>
            <UiText variant='title-large'>{format(outbound.toString(), asset)}</UiText>
          </View>
          <View className='flex-1 gap-0.5'>
            <UiText variant='caption1' className='text-muted'>
              {t('Inbound')}
            </UiText>
            <UiText variant='title-large'>{format(inbound.toString(), asset)}</UiText>
          </View>
        </View>
        <LiquidityBar ours={outbound} theirs={inbound} />
        <UiText variant='caption2' className='text-muted'>
          {t('Total capacity {{amount}} across {{count}} channel', {
            amount: format(capacity.toString(), asset),
            count: live.length,
          })}
        </UiText>
      </Card.Body>
    </Card>
  )
}

function ChannelRow({
  channel,
  asset,
  scope,
}: Props & {
  channel: LightningChannel
  asset: LightningDisplayAsset | undefined
}) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const theirs = theirSideOf(channel)

  return (
    <Link
      href={{
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/channels/[channelId]',
        params: {
          accountGroupId: scope.accountGroupId,
          chainId: scope.chainId,
          channelId: channel.id,
        },
      }}
      asChild
    >
      <UiListGroupPressableItem>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle numberOfLines={1}>
            {channel.peerAlias || shortId(channel.peerId, 8)}
          </ListGroup.ItemTitle>
          <ListGroup.ItemDescription numberOfLines={1}>
            {channel.shortChannelId ?? shortId(channel.id, 8)}
          </ListGroup.ItemDescription>
          {asset && (
            <ListGroup.ItemDescription numberOfLines={1}>
              {t('Ours {{ours}} · Theirs {{theirs}}', {
                ours: format(channel.ours, asset),
                theirs: format(theirs, asset),
              })}
            </ListGroup.ItemDescription>
          )}
          {theirs !== null && (
            <LiquidityBar
              ours={BigInt(channel.ours)}
              theirs={BigInt(theirs)}
              className='mt-1 h-1.5'
            />
          )}
        </ListGroup.ItemContent>
        <ListGroup.ItemSuffix>
          <ChannelStateChip channel={channel} />
        </ListGroup.ItemSuffix>
      </UiListGroupPressableItem>
    </Link>
  )
}
