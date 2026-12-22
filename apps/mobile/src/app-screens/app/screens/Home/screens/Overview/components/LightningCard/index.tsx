import type { Holding, LightningStatus } from '@repo/wallet-core'
import { Card, PressableFeedback } from 'heroui-native'
import { ChevronRightIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useAssetChannels } from '@/app-screens/app/screens/Home/screens/Overview/hooks/use-asset-channels'
import { useFormatAmount } from '@/app-screens/app/screens/Home/screens/Overview/hooks/use-format-amount'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { Groove } from './components/Groove'
import { StatusKey, type StatusTone } from './components/StatusKey'

type Props = {
  holding: Holding
  /** The network the asset is on, with the account whose node holds it. */
  scopedChain: ScopedChain
  /** Opens the asset's Lightning. */
  onPress: () => void
}

/** A Lightning amount (msat) in the asset's base units, rounded down. */
const baseUnitsOf = (msat: string) => (BigInt(msat) / 1000n).toString()

type RankedChannel = { state: 'normal' | 'opening' | 'closing' | 'closed'; peerConnected: boolean }

/** Lower is further along: working, then offline, then opening, then on its way out. */
function channelRankOf({ state, peerConnected }: RankedChannel) {
  if (state === 'normal') return peerConnected ? 0 : 1
  if (state === 'opening') return 2

  return 3
}

/**
 * The asset's Lightning on Home: a key pressed into the card that is the channel's state (its
 * name under it), what the channel can send and receive as a groove with both amounts in the
 * total's unit, and a chevron to the asset's Lightning. While the node does not run, its state
 * takes the groove's place.
 */
export function LightningCard({ holding, scopedChain, onPress }: Props) {
  const { t } = useTranslation()
  const formatAmount = useFormatAmount()
  // The parts read at the total's precision, as the gauge's legend does.
  const formatPart = (amount: string, decimals: number) =>
    formatAmount(amount, decimals, { minimumFractionOf: holding.total })
  const { node, isRunning, channels } = useAssetChannels(scopedChain.scope, holding.assetId)
  const amounts = positionOf(holding, 'lightning')?.amounts

  const keyState = ((): {
    tone: StatusTone
    label: string
    isFilled?: boolean
    isChanging?: boolean
  } => {
    const status = node.status
    if (!status || status.state === 'failed') return { tone: 'danger', label: t('Offline') }
    if (status.state === 'connecting') {
      return { tone: 'warning', label: t('Connecting'), isChanging: true }
    }
    if (status.state === 'starting') {
      return { tone: 'warning', label: t('Setting up'), isChanging: true }
    }
    if (status.state === 'waking') return { tone: 'warning', label: t('Waking'), isChanging: true }
    if (status.state === 'asleep') return { tone: 'muted', label: t('Idle') }

    // Unread channels say nothing yet: neither "No channel" nor a state.
    if (channels.data === undefined) {
      return channels.isError
        ? { tone: 'muted', label: t('Unavailable') }
        : { tone: 'muted', label: t('Loading'), isChanging: true }
    }

    // A working channel speaks for the asset; otherwise the furthest along.
    const channel = channels.data.reduce<(typeof channels.data)[number] | undefined>(
      (best, candidate) =>
        best === undefined || channelRankOf(candidate) < channelRankOf(best) ? candidate : best,
      undefined,
    )
    if (!channel) return { tone: 'muted', label: t('No channel') }

    switch (channel.state) {
      case 'normal':
        return channel.peerConnected
          ? { tone: 'accent', label: t('Active'), isFilled: true }
          : { tone: 'danger', label: t('Offline') }
      case 'opening':
        return { tone: 'warning', label: t('Opening'), isChanging: true }
      case 'closing':
      case 'closed':
        return { tone: 'muted', label: t('Closing') }
    }
  })()

  const body = (() => {
    if (node.failure !== null || !node.status) {
      return (
        <UiText variant='body-small' className='text-muted' numberOfLines={2}>
          {node.failure ?? t("Couldn't reach the Lightning service.")}
        </UiText>
      )
    }

    if (!isRunning) {
      const waits: Partial<Record<LightningStatus['state'], string>> = {
        connecting: t('Connecting to your node…'),
        starting: t('Setting up your node. Usually takes under a minute.'),
        waking: t('Waking your node…'),
        asleep: t('Your node is idle. It wakes when you use Lightning.'),
      }

      return (
        <UiText variant='body-small' className='text-muted' numberOfLines={2}>
          {waits[node.status.state]}
        </UiText>
      )
    }

    if (channels.data === undefined && channels.isError) {
      return (
        <UiText variant='body-small' className='text-muted'>
          {t("Couldn't load your channels.")}
        </UiText>
      )
    }

    if (channels.data === undefined || !amounts) {
      return (
        // The empty groove and a label line hold the loaded body's height, so nothing jumps.
        <UiSkeleton label={t('Loading your Lightning balances')} className='gap-2'>
          <Groove segments={[]} />
          <UiSkeleton.Line className='h-4 w-2/3' isSmall />
        </UiSkeleton>
      )
    }

    if (channels.data.length === 0) {
      return (
        <UiText variant='body-small' className='text-muted' numberOfLines={2}>
          {t('Open a channel to send and receive {{symbol}} over Lightning.', {
            symbol: holding.symbol,
          })}
        </UiText>
      )
    }

    const send = BigInt(amounts.canSend)
    const receive = BigInt(amounts.canReceive)
    const whole = send + receive
    const sendShare = whole === 0n ? 0 : Number((send * 10_000n) / whole) / 10_000

    return (
      <View className='gap-2'>
        <Groove segments={[{ share: sendShare, className: 'bg-accent' }]} />
        <View className='flex-row justify-between'>
          <AmountLabel
            label={t('Send')}
            value={formatPart(baseUnitsOf(amounts.canSend), holding.decimals)}
          />
          <AmountLabel
            label={t('Receive')}
            value={formatPart(baseUnitsOf(amounts.canReceive), holding.decimals)}
          />
        </View>
      </View>
    )
  })()

  return (
    <PressableFeedback
      onPress={onPress}
      accessibilityRole='button'
      accessibilityLabel={t('Lightning, {{state}}', { state: keyState.label })}
      accessibilityHint={t("Opens the asset's Lightning")}
    >
      <Card className='flex-row items-center gap-4 py-3.5'>
        <StatusKey {...keyState} />
        <View className='flex-1 gap-1.5'>
          {/* The chevron tops the column, at its end. */}
          <View className='-mr-1 flex-row justify-end'>
            <UiLucideIcon as={ChevronRightIcon} size={18} className='text-muted' />
          </View>
          {body}
        </View>
      </Card>
    </PressableFeedback>
  )
}

function AmountLabel({ label, value }: { label: string; value: string }) {
  return (
    <UiText variant='body-small' className='text-muted'>
      {label}{' '}
      <UiText variant='body-small' className='text-foreground'>
        {value}
      </UiText>
    </UiText>
  )
}
