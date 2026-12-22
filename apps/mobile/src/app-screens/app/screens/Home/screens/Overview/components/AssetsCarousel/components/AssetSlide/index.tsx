import type { Holding } from '@repo/wallet-core'
import { PressableFeedback } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { hasLightningPart } from '@/app-screens/app/screens/Home/screens/Overview/asset-lightning'
import {
  AssetGauge,
  gaugeHeightOf,
} from '@/app-screens/app/screens/Home/screens/Overview/components/AssetsCarousel/components/AssetGauge'
import { useFormatAmount } from '@/app-screens/app/screens/Home/screens/Overview/hooks/use-format-amount'
import { hiddenAmountsStore } from '@/store/modules/hidden-amounts'
import { cn } from '@/theme/utils'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

// The legend's row under the gauge, kept on every slide once Lightning is on for a network.
export const LEGEND_HEIGHT = 20
export const LEGEND_GAP = 10

type Props = {
  holding: Holding
  /** The network the asset is on, with the account. */
  scopedChain: ScopedChain
  /** The gauge's width. */
  width: number
  /** Whether the slides keep the legend's row, so the carousel's height holds between slides. */
  hasLightning: boolean
  onPress: () => void
}

/** The holding's base units as a share of its total, 0 to 1. */
const shareOf = (amount: string, total: string) => {
  const whole = BigInt(total)
  if (whole === 0n) return 1

  return Number((BigInt(amount) * 10_000n) / whole) / 10_000
}

/**
 * A holding as a gauge: its total inside a half ring pressed into the page, split into the
 * wallet's part and Lightning's once the node takes part in the asset, the two parts named
 * under it in the total's unit. A press opens the asset's sheet.
 */
export function AssetSlide({ holding, scopedChain, width, hasLightning, onPress }: Props) {
  const { t } = useTranslation()
  const formatAmount = useFormatAmount()
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const isLightningOn = useLightning(scopedChain.scope).isEnabled
  const onchain = positionOf(holding, 'onchain')
  const lightning = positionOf(holding, 'lightning')
  const showsLightning = isLightningOn && hasLightningPart(holding)
  const walletShare =
    showsLightning && lightning ? shareOf(onchain?.amount ?? '0', holding.total) : 1
  const total = formatAmount(holding.total, holding.decimals)

  return (
    <PressableFeedback
      onPress={onPress}
      accessibilityRole='button'
      accessibilityLabel={
        isHidden
          ? t('{{symbol}}, amount hidden', { symbol: holding.symbol })
          : t('{{amount}} {{symbol}}', { amount: total, symbol: holding.symbol })
      }
      accessibilityHint={t('Opens the asset details')}
      className='items-center'
      style={{ gap: LEGEND_GAP }}
    >
      <View style={{ width, height: gaugeHeightOf(width) }}>
        <AssetGauge width={width} walletShare={walletShare} />
        {/* The amount sits on the ring's baseline, inside its ends. */}
        <View className='absolute inset-x-0 bottom-0 flex-row items-baseline justify-center gap-1.5 px-9'>
          <UiText
            className='font-display shrink text-[48px] leading-[54px] tracking-[-1.5px]'
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {total}
          </UiText>
          <UiText variant='title-medium' className='text-muted font-normal'>
            {holding.symbol}
          </UiText>
        </View>
      </View>
      {hasLightning && (
        <View
          className='flex-row items-center justify-center gap-4'
          style={{ height: LEGEND_HEIGHT }}
        >
          {showsLightning && (
            <>
              <LegendItem
                label={t('In wallet')}
                value={formatAmount(onchain?.amount ?? '0', holding.decimals, {
                  minimumFractionOf: holding.total,
                })}
                dotClassName='bg-foreground'
              />
              {(() => {
                if (lightning) {
                  return (
                    <LegendItem
                      label={t('In Lightning')}
                      value={formatAmount(lightning.amount, holding.decimals, {
                        minimumFractionOf: holding.total,
                      })}
                      dotClassName='bg-accent'
                    />
                  )
                }

                if (holding.failed.includes('lightning')) {
                  return (
                    <UiText variant='body-small' className='text-muted'>
                      {t("Couldn't load Lightning")}
                    </UiText>
                  )
                }

                return (
                  <UiSkeleton label={t('Loading your Lightning balances')}>
                    <UiSkeleton.Line className='w-28' isSmall />
                  </UiSkeleton>
                )
              })()}
            </>
          )}
        </View>
      )}
    </PressableFeedback>
  )
}

function LegendItem({
  label,
  value,
  dotClassName,
}: {
  label: string
  value: string
  dotClassName: string
}) {
  return (
    <View className='flex-row items-center gap-1.5'>
      <View className={cn('size-2 rounded-full', dotClassName)} />
      <UiText variant='body-small' className='text-muted'>
        {label}{' '}
        <UiText variant='body-small' className='text-foreground'>
          {value}
        </UiText>
      </UiText>
    </View>
  )
}
