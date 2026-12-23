import type { Holding } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { type Href, router } from 'expo-router'
import {
  BottomSheet,
  type BottomSheetRef,
  Button,
  LinkButton,
  ListGroup,
  Separator,
} from 'heroui-native'
import { ArrowDownLeftIcon, ArrowUpRightIcon, ServerIcon } from 'lucide-react-native'
import { Fragment, type ReactNode, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import type { ScopedChain } from '@/api/modules/wallet'
import { useChannelRows } from '@/app-screens/app/hooks/use-channel-rows'
import { useLightningNodeStatus } from '@/app-screens/app/hooks/use-lightning-node-status'
import { splitOf } from '@/app-screens/app/screens/Home/asset-lightning'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { type MsatDisplayAsset, useMsatFormat } from '@/common/lightning/use-msat-format'
import { UiDeboss } from '@/ui/UiDeboss'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

const MARK_SIZE = 40

type Props = {
  /** Setting it mounts the sheet, which presents itself; it closes itself and reports it. */
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  scopedChain: ScopedChain
  holding: Holding
}

/**
 * What the node holds of the asset on chain, between the wallet and the channels: what stays
 * there and why, what is free, what is on its way, and the two moves between it and the wallet.
 */
export function NodeSheet({ isOpen, onOpenChange, ...rest }: Props) {
  const sheetRef = useRef<BottomSheetRef>(null)

  if (!isOpen) return null

  const leaveTo = (href: Href) => {
    sheetRef.current?.dismiss().catch(() => {})
    router.push(href)
  }

  return (
    <BottomSheet ref={sheetRef} initialDetentIndex={0} onDidDismiss={() => onOpenChange(false)}>
      <BottomSheet.Content>
        <BottomSheet.Body>
          <NodeMoney {...rest} onLeave={leaveTo} />
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  )
}

type Row = { key: string; title: string; description: string; value: string; action?: ReactNode }

function NodeMoney({
  scopedChain: { chain, scope },
  holding,
  onLeave,
}: Pick<Props, 'scopedChain' | 'holding'> & { onLeave: (href: Href) => void }) {
  const { t } = useTranslation()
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
  const node = `${splitOf(holding)?.node ?? '0'}000`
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
            description: t('Yours to move or open a channel with'),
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
              <LinkButton
                size='sm'
                onPress={() =>
                  onLeave({
                    pathname: '/lightning/[chainId]/fee-balance',
                    params: { chainId: chain.id },
                  })
                }
              >
                <LinkButton.Label className='text-accent'>{t('Top up')}</LinkButton.Label>
              </LinkButton>
            ),
          },
        ]
      : []),
  ]

  return (
    <View className='gap-5'>
      <View className='flex-row items-center gap-3'>
        <UiDeboss
          depth='medium'
          on='raised'
          className='items-center justify-center'
          style={{ width: MARK_SIZE, height: MARK_SIZE }}
        >
          <UiLucideIcon as={ServerIcon} size={20} className='text-foreground' />
        </UiDeboss>
        <View className='flex-1 gap-0.5'>
          <BottomSheet.Title>
            {t('On your node · {{amount}}', { amount: format(node, asset) })}
          </BottomSheet.Title>
          <BottomSheet.Description>
            {t('On-chain, at the Lightning service. Channels open from here.')}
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
                <ListGroup.Item>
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
          isDisabled={!holding.actions.includes('topUp')}
          onPress={() =>
            onLeave({
              pathname: '/lightning/[chainId]/move',
              params: { ...params, direction: 'in' },
            })
          }
        >
          <UiLucideIcon as={ArrowDownLeftIcon} size={16} className='text-foreground' />
          <Button.Label>{t('Top up')}</Button.Label>
        </Button>
        <Button
          variant='tertiary'
          className='flex-1'
          isDisabled={!holding.actions.includes('withdraw')}
          onPress={() =>
            onLeave({
              pathname: '/lightning/[chainId]/move',
              params: { ...params, direction: 'out' },
            })
          }
        >
          <UiLucideIcon as={ArrowUpRightIcon} size={16} className='text-foreground' />
          <Button.Label numberOfLines={1}>{t('Move to wallet')}</Button.Label>
        </Button>
      </View>
    </View>
  )
}
