import type {
  LightningChannel,
  LightningChannels,
  LightningOperation,
  LightningScope,
} from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { type Href, Redirect, Stack } from 'expo-router'
import { Button, Card, ListGroup, Separator, SkeletonGroup } from 'heroui-native'
import { ArrowUpRightIcon, InfoIcon, RefreshCwIcon } from 'lucide-react-native'
import { Fragment, type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { ChannelGlass } from '@/app-screens/app/components/ChannelGlass'
import { ChannelStateChip } from '@/app-screens/app/components/ChannelStateChip'
import { CopyFactRow } from '@/app-screens/app/components/CopyFactRow'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { LightningScreen } from '@/app-screens/app/components/LightningScreen'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { channelRowsOf } from '@/app-screens/app/hooks/use-channel-rows'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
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

type Props = {
  /** The channel's id, or that of the operation opening it: the node lists it only later. */
  id: string
  /** Where the page leads when neither is known. */
  exitHref: Href
  /** What else the page says of a channel the node lists, under its own facts. */
  renderNodeFacts?: (channel: LightningChannel, asset: MsatDisplayAsset) => ReactNode
}

/**
 * One channel, which is also the page of the operation opening or closing it: the steps while
 * they run, what it can pay and be paid, its facts, and Close.
 */
export function ChannelPage(props: Props) {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Channel')}>
      <ChannelLoader {...props} />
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

function ChannelLoader({ id, exitHref, renderNodeFacts }: Props) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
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

  if (assetId === undefined) return <Redirect href={exitHref} />

  const number = channelRowsOf(channels.data, operations.data, assetId).find(
    row => row.id === channel?.id || row.id === operation?.id,
  )?.number
  // A channel in an asset the provider does not list shows by its id, in base units.
  const asset = assets.assetOf(assetId)

  return (
    <UiPage onRefresh={refresh}>
      <ChannelDetail
        scope={scope}
        channel={channel}
        operation={operation}
        name={number === undefined ? t('Channel') : t('Channel {{number}}', { number })}
        asset={asset}
        native={assets.native}
        nodeFacts={channel && renderNodeFacts?.(channel, asset)}
      />
    </UiPage>
  )
}

type DetailProps = {
  scope: LightningScope
  /** Null until the node lists it, and once it forgot it. */
  channel: LightningChannel | null
  operation: LightningOperation | null
  name: string
  asset: MsatDisplayAsset
  native: MsatDisplayAsset | undefined
  nodeFacts: ReactNode
}

function ChannelDetail({ scope, channel, operation, name, asset, native, nodeFacts }: DetailProps) {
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
        <Note text={t('Payments over this channel wait for its peer to come back.')} />
      )}
      {active?.status === 'running' && (
        <Note
          text={
            isClosing
              ? t(
                  'Payments over it have stopped. If you close the app, it goes on when you open it again.',
                )
              : t('If you close the app, it goes on when you open it again.')
          }
        />
      )}

      <Facts channel={channel} operation={operation} asset={asset} />
      {nodeFacts}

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
            amount: format(operation.amount, asset),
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
  const canReturn =
    operation.kind === 'open-channel' && (failed?.kind === 'open' || failed?.kind === 'fee-balance')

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
          value={t('about {{amount}}', { amount: format(operation.amount, asset) })}
        />,
      ]
    }
    if (operation && channel?.state !== 'normal') {
      const topUp = operation.steps.find(({ kind }) => kind === 'top-up')

      return [
        <DetailRow key='started' label={t('Started')} value={dates.time(operation.createdAt)} />,
        <DetailRow
          key='source'
          label={topUp ? t('From your wallet') : t('From your node')}
          value={format(topUp?.amount ?? operation.amount, asset)}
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
          label={t('Its reserve')}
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

  const shown = facts.filter(fact => fact !== null && fact !== false)

  if (shown.length === 0) return null

  return (
    <ListGroup>
      {shown.map((fact, index) => (
        <Fragment key={fact.key}>
          {index > 0 && <Separator />}
          {fact}
        </Fragment>
      ))}
    </ListGroup>
  )
}
