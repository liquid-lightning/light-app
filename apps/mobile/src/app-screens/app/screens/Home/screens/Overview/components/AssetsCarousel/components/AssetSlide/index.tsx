import type { Holding } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { PressableFeedback } from 'heroui-native'
import { ChevronRightIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { hasLightningPart, shareOf, splitOf } from '@/app-screens/app/screens/Home/asset-lightning'
import { HoldingSplitLegend } from '@/app-screens/app/screens/Home/components/HoldingSplitLegend'
import { LightningMark } from '@/app-screens/app/screens/Home/components/LightningMark'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useFormatAmount } from '@/app-screens/app/screens/Home/hooks/use-format-amount'
import {
  type LightningState,
  useLightningState,
} from '@/app-screens/app/screens/Home/hooks/use-lightning-state'
import {
  AssetGauge,
  gaugeHeightOf,
  gaugeInsetOf,
  type GaugeChannel,
} from '@/app-screens/app/screens/Home/screens/Overview/components/AssetsCarousel/components/AssetGauge'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { UiDeboss } from '@/ui/UiDeboss'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

// The legend under the gauge, kept on every slide once Lightning is on for a network: the
// parts in columns, then the channel's line or its state's sentence in up to two lines, so the
// page below holds still from one state to the next.
const LEGEND_LINE_HEIGHT = 20
const LEGEND_PARTS_HEIGHT = 40
const LEGEND_LINE_GAP = 6
const LEGEND_SENTENCE_HEIGHT = 32
export const LEGEND_HEIGHT = LEGEND_PARTS_HEIGHT + LEGEND_LINE_GAP + LEGEND_SENTENCE_HEIGHT
export const LEGEND_GAP = 10

// The amount's line inside the gauge, on its baseline; the status pill sits over it.
const AMOUNT_HEIGHT = 54
const PILL_HEIGHT = 28
const PILL_GAP = 6
// The pill's press target reaches 44 pt.
const PILL_HIT_SLOP = (44 - PILL_HEIGHT) / 2
// Between the amount and the inside of the innermost track.
const AMOUNT_CLEARANCE = 4

type Props = {
  holding: Holding
  /** The network the asset is on, with the account. */
  scopedChain: ScopedChain
  /** The gauge's width. */
  width: number
  /** Whether the slides keep the legend's room, so the carousel's height holds between slides. */
  hasLightning: boolean
}

/** A Lightning amount (msat) in the asset's base units, rounded down. */
const baseUnitsOf = (msat: string) => BigInt(msat) / 1000n

/**
 * A holding as a gauge: its total inside a half ring pressed into the page, split between the
 * wallet, the node and Lightning once the node takes part in the asset, the parts named under it
 * in the total's unit. With Lightning on for the asset, its channels are a second ring inside,
 * their state a pill above the amount. A press opens the asset's page: on its Lightning when it
 * has any, else on its activity.
 */
export function AssetSlide({ holding, scopedChain, width, hasLightning }: Props) {
  const isLightningOn = useLightning(scopedChain.scope).isEnabled

  // Only an asset with Lightning on reads the node, which wakes it.
  if (isLightningOn && hasLightningPart(holding)) {
    return <LightningAssetSlide holding={holding} scopedChain={scopedChain} width={width} />
  }

  return <SlideBody holding={holding} width={width} hasLightning={hasLightning} lightning={null} />
}

function LightningAssetSlide({ holding, scopedChain, width }: Omit<Props, 'hasLightning'>) {
  const { state } = useLightningState(scopedChain.scope, holding.assetId, holding.symbol)

  return <SlideBody holding={holding} width={width} hasLightning lightning={state} />
}

function SlideBody({
  holding,
  width,
  hasLightning,
  lightning: lightningState,
}: {
  holding: Holding
  width: number
  hasLightning: boolean
  /** The asset's Lightning state, while Lightning is on for it. */
  lightning: LightningState | null
}) {
  const { t } = useTranslation()
  const { format, unitOf } = useFormatAmount()
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  // The parts read at the total's precision, so they line up.
  const formatPart = (amount: string) =>
    format(amount, holding, { minimumFractionOf: holding.total })
  const lightning = positionOf(holding, 'lightning')
  const split = splitOf(holding)
  const showsLightning = lightningState !== null
  const total = format(holding.total, holding)
  const unit = unitOf(holding)

  // What the channel can send and receive, in base units; its capacity is the inner ring's whole.
  const channelAmounts = lightning
    ? {
        send: baseUnitsOf(lightning.amounts.canSend),
        receive: baseUnitsOf(lightning.amounts.canReceive),
      }
    : null
  const capacity = channelAmounts ? channelAmounts.send + channelAmounts.receive : 0n
  const channel: GaugeChannel | undefined = lightningState
    ? {
        figures: lightningState.figures,
        sendShare:
          isHidden || !channelAmounts || capacity === 0n
            ? null
            : shareOf(channelAmounts.send.toString(), capacity.toString()),
      }
    : undefined
  // A hidden split shows the total whole.
  const shares =
    showsLightning && split && !isHidden && holding.total !== '0'
      ? {
          wallet: shareOf(split.wallet, holding.total),
          node: shareOf(split.node, holding.total),
          lightning: shareOf(split.lightning, holding.total),
        }
      : { wallet: 1, node: 0, lightning: 0 }
  const isLive = lightningState?.figures === 'live' && channelAmounts !== null

  const accessibilityLabel = (() => {
    if (isHidden) return t('{{symbol}}, amount hidden', { symbol: holding.symbol })

    const parts = [t('{{amount}} {{symbol}}', { amount: total, symbol: unit })]
    if (showsLightning && split) {
      parts.push(
        t('In wallet {{amount}}', { amount: formatPart(split.wallet) }),
        t('On node {{amount}}', { amount: formatPart(split.node) }),
        t('In Lightning {{amount}}', { amount: formatPart(split.lightning) }),
      )
    }
    if (isLive && channelAmounts) {
      parts.push(
        t('Yours to pay {{amount}}', { amount: formatPart(channelAmounts.send.toString()) }),
        t('Room to be paid {{amount}}', { amount: formatPart(channelAmounts.receive.toString()) }),
      )
    }
    if (lightningState?.sentence) parts.push(lightningState.sentence)

    return parts.join(', ')
  })()

  return (
    <View className='items-center'>
      <Link
        href={{
          pathname: '/asset',
          params: { assetId: holding.assetId, tab: showsLightning ? 'lightning' : 'activity' },
        }}
        asChild
      >
        <PressableFeedback
          accessibilityRole='link'
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={t('Opens the asset details')}
          className='items-center'
          style={{ gap: LEGEND_GAP }}
        >
          <View style={{ width, height: gaugeHeightOf(width) }}>
            <AssetGauge width={width} shares={shares} channel={channel} />
            {/* The amount sits on the ring's baseline, inside its innermost track. */}
            <View
              className='absolute inset-x-0 bottom-0 flex-row items-baseline justify-center gap-1.5'
              style={{
                height: AMOUNT_HEIGHT,
                paddingHorizontal: gaugeInsetOf(width, showsLightning) + AMOUNT_CLEARANCE,
              }}
            >
              <UiText
                variant='amount-display'
                className='shrink'
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {total}
              </UiText>
              <UiText variant='title-medium' className='text-muted font-normal'>
                {unit}
              </UiText>
            </View>
          </View>
          {hasLightning && (
            <View style={{ width, height: LEGEND_HEIGHT, gap: LEGEND_LINE_GAP }}>
              {showsLightning && (
                <>
                  <HoldingSplitLegend holding={holding} style={{ height: LEGEND_PARTS_HEIGHT }} />
                  {(() => {
                    if (isLive && channelAmounts) {
                      return (
                        <View
                          className='flex-row items-center justify-between gap-4'
                          style={{ height: LEGEND_LINE_HEIGHT }}
                        >
                          <ChannelFigure
                            label={t('Yours to pay')}
                            value={formatPart(channelAmounts.send.toString())}
                            swatch={<View className='bg-accent h-[3px] w-3.5 rounded-full' />}
                          />
                          <ChannelFigure
                            label={t('Room')}
                            value={formatPart(channelAmounts.receive.toString())}
                            swatch={
                              <View className='w-3.5 flex-row justify-between'>
                                {[0, 1, 2].map(dot => (
                                  <View key={dot} className='bg-accent size-[3px] rounded-full' />
                                ))}
                              </View>
                            }
                          />
                        </View>
                      )
                    }

                    if (lightningState.sentence !== null) {
                      return (
                        <UiText
                          variant='body-small'
                          className='text-muted text-center'
                          numberOfLines={2}
                        >
                          {lightningState.sentence}
                        </UiText>
                      )
                    }

                    return (
                      <View className='items-center' style={{ height: LEGEND_LINE_HEIGHT }}>
                        <UiSkeleton label={t('Loading your Lightning balances')}>
                          <UiSkeleton.Line className='w-48' isSmall />
                        </UiSkeleton>
                      </View>
                    )
                  })()}
                </>
              )}
            </View>
          )}
        </PressableFeedback>
      </Link>
      {lightningState && (
        // Over the gauge, above the amount: a press target of its own beside the gauge's.
        <View
          className='absolute inset-x-0 items-center'
          style={{ top: gaugeHeightOf(width) - AMOUNT_HEIGHT - PILL_GAP - PILL_HEIGHT }}
          pointerEvents='box-none'
        >
          <LightningPill assetId={holding.assetId} state={lightningState} />
        </View>
      )}
    </View>
  )
}

/** What the channels can pay or be paid, on one line under the parts. */
function ChannelFigure({
  label,
  value,
  swatch,
}: {
  label: string
  value: string
  /** The mark that ties it to its arc of the inner ring. */
  swatch: ReactNode
}) {
  return (
    <View className='shrink flex-row items-center gap-1.5'>
      {swatch}
      <UiText variant='body-small' className='text-muted' numberOfLines={1}>
        {label}{' '}
        <UiText variant='body-small' className='text-foreground font-medium tabular-nums'>
          {value}
        </UiText>
      </UiText>
    </View>
  )
}

/** The asset's Lightning state, pressed into the gauge: its mark, its name and the way to it. */
function LightningPill({ assetId, state }: { assetId: string; state: LightningState }) {
  const { t } = useTranslation()

  return (
    <Link href={{ pathname: '/asset', params: { assetId, tab: 'lightning' } }} asChild>
      <PressableFeedback
        hitSlop={PILL_HIT_SLOP}
        accessibilityRole='link'
        accessibilityLabel={t('Lightning, {{state}}', { state: state.label })}
        accessibilityHint={t("Opens the asset's Lightning")}
      >
        <UiDeboss
          depth='shallow'
          className='flex-row items-center gap-1 pr-2 pl-2.5'
          style={{ height: PILL_HEIGHT }}
        >
          <LightningMark state={state} size='small' />
          <UiText variant='label-medium' className='text-foreground' numberOfLines={1}>
            {state.label}
          </UiText>
          <UiLucideIcon as={ChevronRightIcon} size={12} className='text-muted' />
        </UiDeboss>
      </PressableFeedback>
    </Link>
  )
}
