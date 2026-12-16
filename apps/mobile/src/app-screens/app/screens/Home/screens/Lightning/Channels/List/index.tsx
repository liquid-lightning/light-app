import type { LightningChannel } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Button, Card, Chip, ListGroup, Separator, SkeletonGroup } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import {
  type LightningDisplayAsset,
  useLightningAssets,
} from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { theirSideOf } from '@/app-screens/app/screens/Home/screens/Lightning/Channels/their-side'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { shortId } from '@/helpers/formatters'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { ChannelStateChip } from '../components/ChannelStateChip'

/** The node's channels with their liquidity (light-app `ChannelsTab.kt`), and "+ Open". */
export default function ChannelList() {
  const { t } = useTranslation()
  const { chain } = useLightningRouteChain()

  return (
    <LightningScreen
      title={t('Channels')}
      headerRight={() => (
        <Link
          href={{ pathname: '/lightning/[chainId]/open-channel', params: { chainId: chain.id } }}
          asChild
        >
          <Button variant='ghost' size='sm'>
            <Button.Label>{t('+ Open')}</Button.Label>
          </Button>
        </Link>
      )}
    >
      <ChannelListPage />
    </LightningScreen>
  )
}

function ChannelListPage() {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const assets = useLightningAssets(scope)
  const channels = useQuery(lightningQueries.channels(scope))

  const refresh = () => Promise.all([channels.refetch(), assets.providerAssets.refetch()])

  return (
    <UiPage isKeyboardAware onRefresh={refresh}>
      {(() => {
        const native = assets.native

        if ((!channels.data && channels.isError) || (!native && assets.providerAssets.isError)) {
          return (
            <UiEmptyError
              title={t("Couldn't load your channels.")}
              description={t('Something went wrong while reading the node. Try again.')}
              onRetry={() => void refresh()}
            />
          )
        }

        if (!channels.data || !native) {
          return (
            <UiSkeleton label={t('Loading')}>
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

        return (
          <>
            <LiquiditySummary channels={open} native={native} find={assets.find} />
            {(() => {
              if (open.length === 0) {
                return (
                  <UiEmptyNoData
                    title={t('No channels yet')}
                    description={t('Open one to start sending and receiving on Lightning.')}
                  />
                )
              }

              return (
                <ListGroup>
                  {open.map((channel, index) => (
                    <Fragment key={channel.id}>
                      {index > 0 && <Separator />}
                      <ChannelRow channel={channel} asset={assets.find(channel.assetId)} />
                    </Fragment>
                  ))}
                </ListGroup>
              )
            })()}
          </>
        )
      })()}
    </UiPage>
  )
}

type SummaryProps = {
  channels: LightningChannel[]
  native: LightningDisplayAsset
  find: (assetId: string) => LightningDisplayAsset | undefined
}

/**
 * Outbound and inbound over the native asset's live channels; issued assets'
 * amounts cannot be added to it, so each gets a line of its own.
 */
function LiquiditySummary({ channels, native, find }: SummaryProps) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const live = channels.filter(channel => channel.state === 'normal')
  const sum = (amounts: (string | null)[]) =>
    amounts.reduce((total, amount) => total + BigInt(amount ?? 0), 0n)

  const nativeChannels = live.filter(channel => channel.assetId === native.assetId)
  const outbound = sum(nativeChannels.map(channel => channel.ours))
  const inbound = sum(nativeChannels.map(theirSideOf))
  const capacity = sum(nativeChannels.map(channel => channel.total))
  const issued = new Map<string, LightningChannel[]>()

  for (const channel of live) {
    if (channel.assetId === native.assetId) continue

    issued.set(channel.assetId, [...(issued.get(channel.assetId) ?? []), channel])
  }

  const outboundShare =
    outbound + inbound > 0n ? Number((outbound * 100n) / (outbound + inbound)) : 0

  return (
    <Card>
      <Card.Body className='gap-3'>
        <View className='flex-row gap-4'>
          <View className='flex-1 gap-0.5'>
            <UiText variant='caption1' className='text-muted'>
              {t('Outbound')}
            </UiText>
            <UiText variant='title-large'>{format(outbound.toString(), native)}</UiText>
          </View>
          <View className='flex-1 gap-0.5'>
            <UiText variant='caption1' className='text-muted'>
              {t('Inbound')}
            </UiText>
            <UiText variant='title-large'>{format(inbound.toString(), native)}</UiText>
          </View>
        </View>
        <View
          className='bg-default h-2 flex-row overflow-hidden rounded-full'
          accessibilityRole='progressbar'
          accessibilityLabel={t('Outbound share')}
          accessibilityValue={{ min: 0, max: 100, now: outboundShare }}
        >
          <View className='bg-accent h-full' style={{ width: `${outboundShare}%` }} />
        </View>
        <UiText variant='caption2' className='text-muted'>
          {t('Total capacity {{amount}} across {{count}} channel', {
            amount: format(capacity.toString(), native),
            count: nativeChannels.length,
          })}
        </UiText>
        {[...issued].map(([assetId, assetChannels]) => {
          const asset = find(assetId)

          if (!asset) return null

          return (
            <UiText key={assetId} variant='caption2' className='text-muted'>
              {t('{{symbol}}: out {{outbound}} · in {{inbound}} across {{count}} channel', {
                symbol: asset.symbol,
                outbound: format(sum(assetChannels.map(channel => channel.ours)).toString(), asset),
                inbound: format(sum(assetChannels.map(theirSideOf)).toString(), asset),
                count: assetChannels.length,
              })}
            </UiText>
          )
        })}
      </Card.Body>
    </Card>
  )
}

function ChannelRow({
  channel,
  asset,
}: {
  channel: LightningChannel
  asset: LightningDisplayAsset | undefined
}) {
  const { t } = useTranslation()
  const { chain } = useLightningRouteChain()
  const { format } = useMsatFormat()

  return (
    <Link
      href={{
        pathname: '/lightning/[chainId]/channels/[channelId]',
        params: { chainId: chain.id, channelId: channel.id },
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
                theirs: format(theirSideOf(channel), asset),
              })}
            </ListGroup.ItemDescription>
          )}
        </ListGroup.ItemContent>
        <ListGroup.ItemSuffix>
          <View className='items-end gap-1'>
            <ChannelStateChip channel={channel} />
            {asset && !asset.isNative && (
              <Chip size='sm' variant='soft' color='accent'>
                {asset.symbol}
              </Chip>
            )}
          </View>
        </ListGroup.ItemSuffix>
      </UiListGroupPressableItem>
    </Link>
  )
}
