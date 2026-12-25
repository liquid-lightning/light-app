import { useQuery } from '@tanstack/react-query'
import { type Href, router } from 'expo-router'
import { BottomSheet, Button, ListGroup, Separator } from 'heroui-native'
import { ArrowDownLeftIcon, ArrowUpRightIcon, ServerIcon } from 'lucide-react-native'
import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { useLightningNodeStatus } from '@/app-screens/app/hooks/use-lightning-node-status'
import { splitOf } from '@/app-screens/app/screens/Home/asset-lightning'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useChannelRows } from '@/app-screens/app/screens/Home/hooks/use-channel-rows'
import type { HeldPlace } from '@/app-screens/app/screens/Home/tokens'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { type MsatDisplayAsset, useMsatFormat } from '@/common/lightning/use-msat-format'
import { UiDebossIcon } from '@/ui/UiDebossIcon'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiLinkButtonAccent from '@/ui/UiLinkButton/accent'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { TotalSheet, useLeaveSheets } from './TotalSheet'

type Props = {
  place: HeldPlace
  /** Names the node by its network, where the token has several. */
  namesNetwork: boolean
  onClosed: () => void
}

/**
 * What the node holds of the asset on chain, between the wallet and the channels: what stays
 * there and why, what is free, what is on its way, and the ways to send it out or add to it.
 */
export function NodeSheet({ onClosed, ...money }: Props) {
  return (
    <TotalSheet onClosed={onClosed}>
      <NodeMoney {...money} />
    </TotalSheet>
  )
}

type Row = { key: string; title: string; description: string; value: string; action?: ReactNode }

function NodeMoney({
  place: {
    scopedChain: { chain, scope },
    holding,
  },
  namesNetwork,
}: Omit<Props, 'onClosed'>) {
  const { t } = useTranslation()
  const leave = useLeaveSheets()
  const onLeave = (href: Href) => leave(() => router.push(href))
  const { format } = useMsatFormat()
  const isRunning = useLightningNodeStatus(scope).status?.state === 'on'
  const { native } = useLightningAssets(scope, isRunning)
  const { rows: channels } = useChannelRows(scope, holding.assetId, isRunning)
  const review = useQuery({
    ...lightningQueries.withdrawReview(scope, {
      assetId: holding.assetId,
      amount: { all: true },
    }),
    enabled: isRunning,
  })

  const asset: MsatDisplayAsset = {
    isNative: holding.isNative,
    precision: holding.decimals,
    symbol: holding.symbol,
  }
  const params = { chainId: chain.id, assetId: holding.assetId }
  const amount = format(`${splitOf(holding)?.node ?? '0'}000`, asset)
  const moving = positionOf(holding, 'lightning')?.amounts.moving ?? '0'
  // The channels whose money is between places: "Channel 2 in · Channel 3 back to wallet".
  const travelling = (channels ?? []).flatMap(({ operation, number }) => {
    if (operation?.status !== 'running') return []

    return operation.kind === 'open-channel'
      ? t('Channel {{number}} in', { number })
      : t('Channel {{number}} back to wallet', { number })
  })

  const rows: Row[] = [
    ...(review.data?.reserve
      ? [
          {
            key: 'reserve',
            title: t('Reserve'),
            description: t('Stays while a channel is open'),
            value: format(review.data.reserve, asset),
          },
        ]
      : []),
    ...(review.data
      ? [
          {
            key: 'free',
            title: t('Free'),
            description: t('Can be moved or used to open a channel'),
            value: format(review.data.free, asset),
          },
        ]
      : []),
    ...(moving !== '0'
      ? [
          {
            key: 'moving',
            title: t('On its way'),
            description:
              travelling.length > 0 ? travelling.join(' · ') : t('Waiting for the network'),
            value: format(moving, asset),
          },
        ]
      : []),
    ...(review.data?.feeBalance && native
      ? [
          {
            key: 'fee-balance',
            title: t('Fee balance'),
            description: t("{{native}} that pays {{symbol}} channels' network fees", {
              native: native.symbol,
              symbol: holding.symbol,
            }),
            value: format(review.data.feeBalance, native),
            action: (
              <UiLinkButtonAccent
                size='sm'
                onPress={() =>
                  onLeave({
                    pathname: '/lightning/[chainId]/fee-balance',
                    params: { chainId: chain.id },
                  })
                }
              >
                {t('Top up')}
              </UiLinkButtonAccent>
            ),
          },
        ]
      : []),
  ]

  return (
    <View className='gap-5'>
      <View className='flex-row items-center gap-3'>
        <UiDebossIcon icon={ServerIcon} />
        <View className='flex-1 gap-0.5'>
          <BottomSheet.Title>
            {namesNetwork
              ? t('On your {{network}} node · {{amount}}', { amount, network: chain.name })
              : t('On your node · {{amount}}', { amount })}
          </BottomSheet.Title>
          <BottomSheet.Description>
            {t('On-chain funds on your Lightning node. They are used to open channels.')}
          </BottomSheet.Description>
        </View>
      </View>

      {(() => {
        if (review.data === undefined && review.isError) {
          return (
            <View className='flex-row items-center justify-between gap-4'>
              <UiText variant='body-medium' className='text-muted flex-1'>
                {t("Couldn't read your node. Try again.")}
              </UiText>
              <Button variant='tertiary' size='sm' onPress={() => void review.refetch()}>
                {t('Try again')}
              </Button>
            </View>
          )
        }

        if (review.data === undefined && isRunning) {
          return (
            <UiSkeleton label={t('Loading the node wallet')}>
              <UiSkeleton.Line className='w-2/3' />
              <UiSkeleton.Line className='w-1/2' />
            </UiSkeleton>
          )
        }

        if (rows.length === 0) return null

        return (
          <ListGroup className='bg-default'>
            {rows.map((row, index) => (
              <Fragment key={row.key}>
                {index > 0 && <Separator />}
                {/* As one element, the row would hide its button from VoiceOver. */}
                <ListGroup.Item accessible={row.action === undefined}>
                  <ListGroup.ItemContent>
                    <ListGroup.ItemTitle>{row.title}</ListGroup.ItemTitle>
                    <ListGroup.ItemDescription>{row.description}</ListGroup.ItemDescription>
                  </ListGroup.ItemContent>
                  <ListGroup.ItemSuffix className='items-end gap-1'>
                    <UiText variant='title-small' className='tabular-nums'>
                      {row.value}
                    </UiText>
                    {row.action}
                  </ListGroup.ItemSuffix>
                </ListGroup.Item>
              </Fragment>
            ))}
          </ListGroup>
        )
      })()}

      <View className='flex-row gap-2'>
        <Button
          variant='tertiary'
          className='flex-1'
          isDisabled={!holding.actions.includes('withdraw')}
          onPress={() => onLeave({ pathname: '/lightning/[chainId]/node/send', params })}
        >
          <UiLucideIcon as={ArrowUpRightIcon} size={16} className='text-foreground' />
          <Button.Label>{t('Send')}</Button.Label>
        </Button>
        <Button
          variant='tertiary'
          className='flex-1'
          onPress={() => onLeave({ pathname: '/lightning/[chainId]/node/receive', params })}
        >
          <UiLucideIcon as={ArrowDownLeftIcon} size={16} className='text-foreground' />
          <Button.Label>{t('Receive')}</Button.Label>
        </Button>
      </View>
    </View>
  )
}
