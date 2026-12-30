import type {
  ChainRecord,
  LightningChannel,
  LightningChannels,
  LightningOperation,
  LightningScope,
} from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { Button, Card, SkeletonGroup } from 'heroui-native'
import { ArrowUpRightIcon, InfoIcon, RefreshCwIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { LightningScreen } from '@/app-screens/app/components/LightningScreen'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { ChannelGlass } from '@/app-screens/app/screens/Home/components/ChannelGlass'
import { ChannelStateChip } from '@/app-screens/app/screens/Home/components/ChannelStateChip'
import { channelRowsOf } from '@/app-screens/app/screens/Home/hooks/use-channel-rows'
import { CopyFactRow } from '@/common/CopyFactRow'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { type MsatDisplayAsset, useMsatFormat } from '@/common/lightning/use-msat-format'
import { useActivityDates } from '@/common/use-activity-dates'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { CloseChannelSheet } from './components/CloseChannelSheet'
import { OperationSteps } from './components/OperationSteps'
import { TechnicalDetails } from './components/TechnicalDetails'

/**
 * One channel, which is also the page of the operation opening or closing it (`channelId` takes
 * either's id: the node lists a new channel only later): the steps while they run, what it can
 * pay and be paid, its facts, and Close.
 */
export default function Channel() {
  const { t } = useTranslation()
  const { channelId } = useLocalSearchParams<'/lightning/[chainId]/channel/[channelId]'>()

  return (
    <LightningScreen title={t('Channel')}>
      <ChannelLoader id={channelId} />
    </LightningScreen>
  )
}

/** The channel `id` names, and the newest operation that opened or closed it. */
function findChannel(id: string, channels: LightningChannels, operations: LightningOperation[]) {
  const channelId = operations.find(operation => operation.id === id)?.channelId ?? id
  const operation =
    operations.find(
      candidate =>
        candidate.id === channelId ||
        (candidate.channelId === channelId &&
          (candidate.kind === 'open-channel' || candidate.kind === 'close-channel')),
    ) ?? null

  return { channel: channels.open.find(channel => channel.id === channelId) ?? null, operation }
}

function ChannelLoader({ id }: { id: string }) {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()
  const assets = useLightningAssets(scope)
  const channels = useQuery(lightningQueries.channels(scope))
  const operations = useQuery(lightningQueries.operations(scope))

  const refresh = () =>
    Promise.all([channels.refetch(), operations.refetch(), assets.providerAssets.refetch()])

  if (!channels.data || !operations.data) {
    return (
      <UiPage onRefresh={refresh}>
        {(() => {
          if (channels.isError || operations.isError) {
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
              <SkeletonGroup.Item className='h-6 w-20 rounded-full' />
              <SkeletonGroup.Item className='h-36 rounded-3xl' />
              <UiSkeleton.List rows={4} hasSeparators />
            </UiSkeleton>
          )
        })()}
      </UiPage>
    )
  }

  const { channel, operation } = findChannel(id, channels.data, operations.data)
  const assetId = channel?.assetId ?? operation?.assetId

  if (assetId === undefined) return <Redirect href='/' />

  const number = channelRowsOf(channels.data, operations.data, assetId).find(
    row => row.id === channel?.id || row.id === operation?.id,
  )?.number
  // A channel in an asset the provider does not list shows by its id, in base units.
  const asset = assets.assetOf(assetId)

  return (
    <UiPage onRefresh={refresh}>
      <ChannelDetail
        chain={chain}
        scope={scope}
        channel={channel}
        operation={operation}
        name={number === undefined ? t('Channel') : t('Channel {{number}}', { number })}
        asset={asset}
        native={assets.native}
      />
    </UiPage>
  )
}

type DetailProps = {
  chain: ChainRecord
  scope: LightningScope
  /** Null until the node lists it, and once it forgot it. */
  channel: LightningChannel | null
  operation: LightningOperation | null
  name: string
  asset: MsatDisplayAsset
  native: MsatDisplayAsset | undefined
}

function ChannelDetail({ chain, scope, channel, operation, name, asset, native }: DetailProps) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const [isCloseOpen, setIsCloseOpen] = useState(false)

  const active = operation?.status === 'done' ? null : operation
  const isUsable = channel?.state === 'normal'
  const isOpening = channel?.state === 'opening'
  const isClosing = active?.kind === 'close-channel'
  // A channel in use needs no history; one coming, going or gone is told by its steps.
  const showsSteps = operation !== null && (active !== null || !isUsable)
  const canClose = active === null && (isUsable || isOpening)
  // Opened, and gone from the node's list since: closed without this app.
  const isOpened = operation?.steps.every(({ status }) => status === 'done') ?? false
  // While it opens, the node may not have figures yet.
  const hasFigures =
    channel !== null &&
    !isClosing &&
    (isUsable || (isOpening && channel.receivable !== '0' && channel.spendable !== '0'))

  return (
    <>
      <Stack.Screen options={{ title: name }} />
      <View className='self-start'>
        <ChannelStateChip channel={channel} operation={active ?? operation} />
      </View>

      {showsSteps && (
        <View className='gap-3'>
          <OperationSteps operation={operation} asset={asset} native={native} />
          {active?.status === 'stopped' && <StoppedActions scope={scope} operation={active} />}
        </View>
      )}

      {hasFigures && (
        <Card>
          <ChannelGlass
            asset={asset}
            canSend={channel.spendable}
            canReceive={channel.receivable}
            isStale={isUsable && !channel.peerConnected}
          />
        </Card>
      )}

      {isUsable && !isClosing && !channel.peerConnected && (
        <Note text={t("This channel is offline. You can't use it to send or receive right now.")} />
      )}
      {active?.status === 'running' && (
        <Note
          text={
            isClosing
              ? t(
                  'You can no longer pay through this channel. You can close the app: closing the channel will continue when you open it again.',
                )
              : t('You can close the app. This will continue when you open it again.')
          }
        />
      )}

      <Facts channel={channel} operation={operation} asset={asset} />
      {channel && <TechnicalDetails chain={chain} channel={channel} asset={asset} />}

      {channel && canClose && (
        <Button variant='tertiary' onPress={() => setIsCloseOpen(true)}>
          <Button.Label className='text-danger'>{t('Close channel')}</Button.Label>
        </Button>
      )}
      {channel && (
        <CloseChannelSheet
          isOpen={isCloseOpen}
          onOpenChange={setIsCloseOpen}
          scope={scope}
          channel={channel}
          name={name}
          asset={asset}
          native={native}
        />
      )}
      {operation?.kind === 'open-channel' && !channel && isOpened && (
        <Note
          text={t('This channel is closed. Its {{amount}} went back to your node.', {
            amount: format(operation.amount, asset, { hideable: false }),
          })}
        />
      )}
    </>
  )
}

function Note({ text }: { text: string }) {
  return (
    <View className='flex-row gap-2 px-1'>
      <UiLucideIcon as={InfoIcon} size={16} className='text-muted mt-0.5' />
      <UiText variant='body-small' className='text-muted flex-1'>
        {text}
      </UiText>
    </View>
  )
}

/** What to do about a stopped operation: its step again, or an opening's money back to the wallet. */
function StoppedActions({
  scope,
  operation,
}: {
  scope: LightningScope
  operation: LightningOperation
}) {
  const { t } = useTranslation()
  const errorMessage = useLightningErrorMessage()
  const retry = useMutation(lightningMutations.retryOperation(scope))
  const returnToWallet = useMutation(lightningMutations.returnToWallet(scope))
  const isPending = retry.isPending || returnToWallet.isPending
  const error = retry.error ?? returnToWallet.error
  const failed = operation.steps.find(({ status }) => status === 'failed')
  // Only an opening that got its money to the node has any to bring back.
  const canReturn = operation.kind === 'open-channel' && failed?.kind === 'open'

  return (
    <>
      {error && (
        <MutationErrorAlert
          message={errorMessage.ofError(error, t("That didn't work. Try again in a moment."))}
        />
      )}
      <View className='flex-row flex-wrap gap-2'>
        <Button
          variant='tertiary'
          size='sm'
          isDisabled={isPending}
          onPress={() => retry.mutate(operation.id)}
        >
          <UiLucideIcon as={RefreshCwIcon} size={16} className='text-foreground' />
          <Button.Label>{t('Try again')}</Button.Label>
        </Button>
        {canReturn && (
          <Button
            variant='tertiary'
            size='sm'
            isDisabled={isPending}
            onPress={() => returnToWallet.mutate(operation.id)}
          >
            <UiLucideIcon as={ArrowUpRightIcon} size={16} className='text-foreground' />
            <Button.Label>{t('Move to wallet')}</Button.Label>
          </Button>
        )}
      </View>
    </>
  )
}

function Facts({
  channel,
  operation,
  asset,
}: Pick<DetailProps, 'channel' | 'operation' | 'asset'>) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const dates = useActivityDates()

  const facts = (() => {
    if (operation?.kind === 'close-channel') {
      const isDone = operation.status === 'done'

      return [
        <DetailRow
          key='closing'
          label={isDone ? t('Closed') : t('Closing')}
          value={dates.time(isDone ? operation.updatedAt : operation.createdAt)}
        />,
        <DetailRow
          key='back'
          label={isDone ? t('Came back') : t('Coming back')}
          value={t('about {{amount}}', {
            amount: format(operation.amount, asset, { hideable: false }),
          })}
        />,
      ]
    }
    if (operation && channel?.state !== 'normal') {
      // The channel's own money, not the coin that pays an issued asset's fees.
      const topUp = operation.steps.find(
        ({ assetId, kind }) => kind === 'top-up' && assetId === operation.assetId,
      )

      return [
        <DetailRow key='started' label={t('Started')} value={dates.time(operation.createdAt)} />,
        <DetailRow
          key='source'
          label={topUp ? t('From your wallet') : t('From your node')}
          value={format(topUp?.amount ?? operation.amount, asset, { hideable: false })}
        />,
      ]
    }
    if (!channel) return []

    return [
      operation?.kind === 'open-channel' && (
        <DetailRow key='opened' label={t('Opened')} value={dates.date(operation.createdAt)} />
      ),
      <DetailRow key='size' label={t('Size')} value={format(channel.total, asset)} />,
      channel.ourReserve !== null && (
        <DetailRow
          key='reserve'
          label={t('Channel reserve')}
          value={format(channel.ourReserve, asset)}
        />
      ),
      channel.fundingTxid !== null && (
        <CopyFactRow
          key='txid'
          label={t('Opening transaction')}
          value={channel.fundingTxid}
          copiedMessage={t('Transaction ID copied')}
        />
      ),
    ]
  })()

  return <DetailList>{facts}</DetailList>
}
