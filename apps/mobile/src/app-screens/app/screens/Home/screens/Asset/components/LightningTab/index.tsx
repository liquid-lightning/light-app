import { Button, Card, Chip } from 'heroui-native'
import { PlusIcon, ZapIcon } from 'lucide-react-native'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { LightningNodeWait } from '@/app-screens/app/components/LightningNodeWait'
import { leadingLightningOf } from '@/app-screens/app/screens/Home/asset-lightning'
import { ChannelGlass } from '@/app-screens/app/screens/Home/components/ChannelGlass'
import {
  LightningStates,
  type PlaceLightning,
} from '@/app-screens/app/screens/Home/components/LightningStates'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { type HeldPlace, spreadOf } from '@/app-screens/app/screens/Home/tokens'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { ChannelList } from './components/ChannelList'
import { LightningTools } from './components/LightningTools'
import { OpenChannel } from './components/OpenChannel'
import { StatusKey } from './components/StatusKey'

type Props = {
  /** The networks where Lightning takes part in the token, never none: each has a node. */
  places: readonly HeldPlace[]
} & Pick<ComponentProps<typeof OpenChannel>, 'token' | 'onTurnOnLightning'>

/**
 * The token's Lightning on all its networks, inside the asset page's tab: what one payment can
 * send and receive, read only, which is one network's; the channels with whatever moves them; its
 * invoices and test coins; who holds it. While no node runs, one card says so in place of the
 * figures, the last channels dimmed.
 */
export function LightningTab({ token, places, onTurnOnLightning }: Props) {
  const namesNetwork = spreadOf(token).length > 1

  return (
    <LightningStates places={places}>
      {states => {
        const leading = leadingLightningOf(states)
        // The leading network's own trouble is its card.
        const failed = states.filter(state => state !== leading && state.node.failure !== null)

        return (
          <View className='gap-4'>
            {[...(leading ? [leading] : []), ...failed].map(state => (
              <LightningCard
                key={state.place.assetId}
                lightning={state}
                namesNetwork={namesNetwork}
                token={token}
                onTurnOnLightning={onTurnOnLightning}
              />
            ))}
            {states.some(({ channels }) => (channels.rows ?? []).length > 0) && (
              <ChannelList
                states={states}
                namesNetwork={namesNetwork}
                token={token}
                onTurnOnLightning={onTurnOnLightning}
              />
            )}
            <LightningTools states={states} />
          </View>
        )
      }}
    </LightningStates>
  )
}

/** One network's node and channels in a card: what they can do now, or why they can't. */
function LightningCard({
  lightning: { place, node, isRunning, channels, state },
  namesNetwork,
  token,
  onTurnOnLightning,
}: {
  lightning: PlaceLightning
  namesNetwork: boolean
} & Pick<Props, 'token' | 'onTurnOnLightning'>) {
  const { t } = useTranslation()
  const { holding, scopedChain } = place
  const { rows } = channels
  const amounts = positionOf(holding, 'lightning')?.amounts
  const network = scopedChain.chain.name

  return (() => {
    if (node.failure !== null) {
      return (
        <Card>
          <View className='flex-row items-center gap-3'>
            <StatusKey tone='danger' />
            <View className='flex-1 gap-0.5'>
              <UiText variant='title-small'>
                {namesNetwork
                  ? t('{{network}} · {{line}}', { line: node.failure, network })
                  : node.failure}
              </UiText>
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
          <OpenChannel token={token} onTurnOnLightning={onTurnOnLightning}>
            <Button>
              <UiLucideIcon as={PlusIcon} size={18} className='text-background' />
              <Button.Label>{t('Open a channel')}</Button.Label>
            </Button>
          </OpenChannel>
        </Card>
      )
    }

    // Only channels coming or going: their rows say it, there is nothing to pay with yet.
    if (rows && state.figures !== 'live' && state.figures !== 'stale') return null

    return (
      <Card className='gap-4'>
        <View className='flex-row items-center gap-2'>
          <UiLucideIcon as={ZapIcon} size={18} className='text-accent' fill='currentColor' />
          <UiText variant='title-medium' className='flex-1'>
            {namesNetwork ? t('In one payment') : t('Lightning')}
          </UiText>
          {namesNetwork && (
            <UiText variant='body-small' className='text-muted'>
              {t('on {{network}}', { network })}
            </UiText>
          )}
        </View>
        {rows && amounts && (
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
        )}
        {!(rows && amounts) && (
          <UiSkeleton label={t('Loading your Lightning balances')} className='gap-3'>
            <UiSkeleton.Line className='w-full' />
            <UiSkeleton.Line className='w-2/3' isSmall />
          </UiSkeleton>
        )}
      </Card>
    )
  })()
}
