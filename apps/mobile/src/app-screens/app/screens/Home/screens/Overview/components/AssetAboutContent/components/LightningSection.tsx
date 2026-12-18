import {
  type CloseChannelResult,
  HOLDING_SOURCES,
  type Holding,
  type LightningChannel,
  type LightningScope,
} from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { type Href, router } from 'expo-router'
import { Alert, Button, ListGroup } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningMutations } from '@/api/modules/lightning'
import type { ScopedChain } from '@/api/modules/wallet'
import { DangerConfirmDialog } from '@/app-screens/app/components/DangerConfirmDialog'
import { LightningNodeWait } from '@/app-screens/app/components/LightningNodeWait'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useFeeBalance } from '@/app-screens/app/hooks/use-fee-balance'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { AssetLightningChip } from '@/app-screens/app/screens/Home/screens/Overview/components/AssetLightningChip'
import { useAssetActions } from '@/app-screens/app/screens/Home/screens/Overview/hooks/use-asset-actions'
import { useAssetChannels } from '@/app-screens/app/screens/Home/screens/Overview/hooks/use-asset-channels'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { SourceLines } from './SourceLines'

type Props = {
  /** The network the asset is on, with the account whose node holds it. */
  scopedChain: ScopedChain
  holding: Holding
  /** Closes the sheet; it resolves once the sheet is gone, before any navigation. */
  onLeave: () => Promise<void>
}

/**
 * The asset's Lightning, as light-app's asset page shows it (`MainTab.kt:319-401`): the node's
 * state while it does not run (with a way to reconnect when offline), where the asset's money is,
 * an issued asset's fee balance, its moves between the wallet and the node, and its channel: open
 * one when there is none, close the only one, or manage several in the account's settings.
 */
export function LightningSection({ scopedChain: { chain, scope }, holding, onLeave }: Props) {
  const { t } = useTranslation()
  const { node, isRunning, channels } = useAssetChannels(scope, holding.assetId)
  const { status, failure, reconnect, isReconnecting } = node
  const actionsOf = useAssetActions()
  // Top-up and withdrawal, as the core offers them for what the wallet and the node hold.
  const moves = actionsOf(holding).filter(action => !action.isPrimary)

  const leaveTo = async (href: Href) => {
    await onLeave()
    router.push(href)
  }

  return (
    <View className='gap-3'>
      <View className='flex-row items-center gap-2'>
        <UiLucideIcon as={ZapIcon} size={18} className='text-accent' />
        <UiText variant='title-small' className='flex-1' numberOfLines={1}>
          {t('Lightning · {{symbol}}', { symbol: holding.symbol })}
        </UiText>
        <AssetLightningChip scope={scope} assetId={holding.assetId} />
      </View>
      {failure !== null && (
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t('Offline')}</Alert.Title>
            <Alert.Description>{failure}</Alert.Description>
          </Alert.Content>
          <Button variant='secondary' size='sm' isDisabled={isReconnecting} onPress={reconnect}>
            {t('Reconnect')}
          </Button>
        </Alert>
      )}
      {status && <LightningNodeWait status={status} />}
      <View className='gap-1'>
        {HOLDING_SOURCES.map(source => (
          <SourceLines key={source} source={source} holding={holding} />
        ))}
      </View>
      {isRunning && !holding.isNative && (
        <FeeBalanceRow
          scope={scope}
          onPress={() =>
            void leaveTo({
              pathname: '/lightning/[chainId]/fee-balance',
              params: { chainId: chain.id },
            })
          }
        />
      )}
      {moves.length > 0 && (
        <View className='flex-row gap-2'>
          {moves.map(action => (
            <Button
              key={action.id}
              variant='secondary'
              className='flex-1'
              onPress={() => void leaveTo(action.href)}
            >
              <UiLucideIcon as={action.icon} size={18} className='text-accent-soft-foreground' />
              <Button.Label numberOfLines={1}>{action.label}</Button.Label>
            </Button>
          ))}
        </View>
      )}
      {(() => {
        // The node's channels read once it runs; until then its state above is the answer.
        if (!isRunning) return null

        if (channels.data === undefined && channels.isError) {
          return (
            <Alert status='danger'>
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{t("Couldn't load your channels.")}</Alert.Title>
              </Alert.Content>
              <Button
                variant='secondary'
                size='sm'
                isDisabled={channels.isFetching}
                onPress={() => void channels.refetch()}
              >
                {t('Try again')}
              </Button>
            </Alert>
          )
        }

        if (channels.data === undefined) {
          return (
            <UiSkeleton label={t('Loading')}>
              <UiSkeleton.Button />
            </UiSkeleton>
          )
        }

        const [channel, ...others] = channels.data

        if (!channel) {
          return (
            <Button
              variant='secondary'
              onPress={() =>
                void leaveTo({
                  pathname: '/lightning/[chainId]/open-channel',
                  params: { chainId: chain.id, assetId: holding.assetId },
                })
              }
            >
              {t('Open {{symbol}} channel', { symbol: holding.symbol })}
            </Button>
          )
        }

        if (others.length > 0) {
          return (
            <ListGroup>
              <UiListGroupPressableItem
                onPress={() =>
                  void leaveTo({
                    pathname: '/settings/account/[accountGroupId]/lightning/[chainId]',
                    params: { accountGroupId: scope.accountGroupId, chainId: scope.chainId },
                  })
                }
              >
                <ListGroup.ItemContent>
                  <ListGroup.ItemTitle>{t('Manage channels')}</ListGroup.ItemTitle>
                  <ListGroup.ItemDescription>
                    {t('{{count}} channel', { count: channels.data.length })}
                  </ListGroup.ItemDescription>
                </ListGroup.ItemContent>
                <ListGroup.ItemSuffix />
              </UiListGroupPressableItem>
            </ListGroup>
          )
        }

        return <ChannelClose scope={scope} channel={channel} />
      })()}
    </View>
  )
}

/**
 * The node's fee balance in the native asset, which pays an issued asset's on-chain fees, leading
 * to its top-up, with a warning while it is short (light-app `MainTab.kt:379-381`).
 */
function FeeBalanceRow({ scope, onPress }: { scope: LightningScope; onPress: () => void }) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const { native, balance, isShort, shortReason } = useFeeBalance(scope, 'send')

  if (!native) return null

  return (
    <View className='gap-3'>
      <ListGroup>
        <UiListGroupPressableItem onPress={onPress}>
          <ListGroup.ItemContent>
            <ListGroup.ItemDescription>
              {t('Fee balance ({{symbol}})', { symbol: native.symbol })}
            </ListGroup.ItemDescription>
            <ListGroup.ItemTitle>{format(balance ?? null, native)}</ListGroup.ItemTitle>
          </ListGroup.ItemContent>
          <ListGroup.ItemSuffix />
        </UiListGroupPressableItem>
      </ListGroup>
      {isShort && shortReason !== null && (
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{shortReason}</Alert.Title>
          </Alert.Content>
        </Alert>
      )}
    </View>
  )
}

/** The asset's only live channel closed in place, once confirmed (light-app `ChannelDetailSheet`). */
function ChannelClose({ scope, channel }: { scope: LightningScope; channel: LightningChannel }) {
  const { t } = useTranslation()
  const errorMessage = useLightningErrorMessage()
  const close = useMutation(lightningMutations.closeChannel(scope))
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [closed, setClosed] = useState<CloseChannelResult | null>(null)

  const canClose = channel.state === 'opening' || channel.state === 'normal'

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
      {closed && (
        <Alert status='success'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{closedMessages[closed.closeType]}</Alert.Title>
          </Alert.Content>
        </Alert>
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
