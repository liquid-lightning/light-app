import type { Holding } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { Button, Card, Chip } from 'heroui-native'
import { PlusIcon, ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { LightningNodeWait } from '@/app-screens/app/components/LightningNodeWait'
import { ChannelGlass } from '@/app-screens/app/screens/Home/components/ChannelGlass'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useLightningState } from '@/app-screens/app/screens/Home/hooks/use-lightning-state'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { ChannelList } from './components/ChannelList'
import { LightningTools } from './components/LightningTools'
import { StatusKey } from './components/StatusKey'

type Props = {
  /** The network the asset is on, with the account whose node holds it. */
  scopedChain: ScopedChain
  holding: Holding
}

/**
 * The asset's Lightning, inside the asset page's tab: what its channels can pay and be paid, read
 * only; the channels with whatever moves them; its invoices and test coins; who holds it. While
 * the node does not run, one card says so in place of the figures, the last channels dimmed.
 */
export function LightningTab({ scopedChain, holding }: Props) {
  const { t } = useTranslation()
  const { scope } = scopedChain
  const { node, isRunning, channels, state } = useLightningState(
    scope,
    holding.assetId,
    holding.symbol,
  )
  const { rows } = channels
  const amounts = positionOf(holding, 'lightning')?.amounts

  const lightning = (() => {
    if (node.failure !== null) {
      return (
        <Card>
          <View className='flex-row items-center gap-3'>
            <StatusKey tone='danger' />
            <View className='flex-1 gap-0.5'>
              <UiText variant='title-small'>{node.failure}</UiText>
              <UiText variant='body-small' className='text-muted'>
                {t("You can't send or receive over Lightning right now.")}
              </UiText>
            </View>
            <Button
              variant='tertiary'
              size='sm'
              isDisabled={node.isReconnecting}
              onPress={node.reconnect}
            >
              {t('Reconnect')}
            </Button>
          </View>
        </Card>
      )
    }

    // Its waits, told by the wait itself.
    if (!isRunning && state.isChanging && node.status) {
      return <LightningNodeWait status={node.status} />
    }

    if (rows === undefined && channels.isError) {
      return (
        <Card>
          <View className='flex-row items-center justify-between gap-3'>
            <UiText variant='body-medium' className='text-muted flex-1'>
              {t("Couldn't load your channels.")}
            </UiText>
            <Button
              variant='tertiary'
              size='sm'
              isDisabled={channels.isFetching}
              onPress={() => void channels.refetch()}
            >
              {t('Try again')}
            </Button>
          </View>
        </Card>
      )
    }

    if (rows?.length === 0) {
      return (
        <Card className='gap-4'>
          <View className='gap-1.5'>
            <View className='flex-row items-center gap-2'>
              <UiLucideIcon as={ZapIcon} size={18} className='text-accent' fill='currentColor' />
              <UiText variant='title-medium'>{t('Lightning')}</UiText>
              <Chip size='sm' variant='soft' color='default'>
                {t('No channel')}
              </Chip>
            </View>
            <UiText variant='body-medium' className='text-muted'>
              {t('Open a channel to pay with {{symbol}} over Lightning.', {
                symbol: holding.symbol,
              })}
            </UiText>
          </View>
          <Link
            href={{
              pathname: '/lightning/[chainId]/open-channel',
              params: { chainId: scope.chainId, assetId: holding.assetId },
            }}
            asChild
          >
            <Button>
              <UiLucideIcon as={PlusIcon} size={18} className='text-background' />
              <Button.Label>{t('Open a channel')}</Button.Label>
            </Button>
          </Link>
        </Card>
      )
    }

    // Only channels coming or going: their rows say it, there is nothing to pay with yet.
    if (rows && state.figures !== 'live' && state.figures !== 'stale') return null

    return (
      <Card className='gap-4'>
        <View className='flex-row items-center gap-2'>
          <UiLucideIcon as={ZapIcon} size={18} className='text-accent' fill='currentColor' />
          <UiText variant='title-medium'>{t('Lightning')}</UiText>
        </View>
        {rows && amounts ? (
          <ChannelGlass
            asset={{
              isNative: holding.isNative,
              precision: holding.decimals,
              symbol: holding.symbol,
            }}
            canSend={amounts.canSend}
            canReceive={amounts.canReceive}
            isStale={state.figures === 'stale'}
          />
        ) : (
          <UiSkeleton label={t('Loading your Lightning balances')} className='gap-3'>
            <UiSkeleton.Line className='w-full' />
            <UiSkeleton.Line className='w-2/3' isSmall />
          </UiSkeleton>
        )}
      </Card>
    )
  })()

  return (
    <View className='gap-4'>
      {lightning}
      {rows && rows.length > 0 && (
        <ChannelList scope={scope} holding={holding} rows={rows} isRunning={isRunning} />
      )}
      <LightningTools scopedChain={scopedChain} holding={holding} isRunning={isRunning} />
    </View>
  )
}
