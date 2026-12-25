import { PressableFeedback } from 'heroui-native'
import { InfoIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { type StyleProp, View, type ViewStyle } from 'react-native'

import { tokenSplitOf } from '@/app-screens/app/screens/Home/asset-lightning'
import { useFormatAmount } from '@/app-screens/app/screens/Home/hooks/use-format-amount'
import { heldPlacesOf, type Token } from '@/app-screens/app/screens/Home/tokens'
import { cn } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

type Props = {
  token: Token
  /** Makes "On node" a button to what the node holds. */
  onNodePress?: () => void
  style?: StyleProp<ViewStyle>
}

/**
 * A token's split named in three columns, in the total's unit: in the wallet, on the node, in
 * Lightning; or that the node's side couldn't load, or its skeleton while it loads.
 */
export function SplitLegend({ token, onNodePress, style }: Props) {
  const { t } = useTranslation()
  const { format } = useFormatAmount()
  const split = tokenSplitOf(token)
  // The parts read at the total's precision, so they line up.
  const formatPart = (amount: string) => format(amount, token, { minimumFractionOf: token.total })

  if (!split) {
    return (
      <View className='flex-row items-center justify-between gap-4 py-1' style={style}>
        {(() => {
          if (heldPlacesOf(token).some(({ holding }) => holding.failed.includes('lightning'))) {
            return (
              <UiText variant='body-small' className='text-muted'>
                {t("Couldn't load Lightning")}
              </UiText>
            )
          }

          return (
            <UiSkeleton
              label={t('Loading your Lightning balances')}
              className='flex-1 flex-row justify-between gap-4'
            >
              <UiSkeleton.Line className='w-20' isSmall />
              <UiSkeleton.Line className='w-20' isSmall />
              <UiSkeleton.Line className='w-20' isSmall />
            </UiSkeleton>
          )
        })()}
      </View>
    )
  }

  const node = (
    <Part
      label={t('On node')}
      value={formatPart(split.node)}
      swatch='bg-muted/55'
      align='center'
      suffix={onNodePress && <UiLucideIcon as={InfoIcon} size={14} className='text-muted' />}
    />
  )

  return (
    <View className='flex-row items-center justify-between gap-2' style={style}>
      <View className='flex-1 py-1'>
        <Part
          label={t('In wallet')}
          value={formatPart(split.wallet)}
          swatch='bg-foreground/80'
          align='start'
        />
      </View>
      {(() => {
        if (!onNodePress) return <View className='shrink py-1'>{node}</View>

        return (
          <PressableFeedback
            accessibilityRole='button'
            accessibilityHint={t('Shows what your node holds')}
            onPress={onNodePress}
            className='bg-default/60 min-h-11 shrink justify-center rounded-2xl px-3 py-1'
          >
            {node}
          </PressableFeedback>
        )
      })()}
      <View className='flex-1 py-1'>
        <Part
          label={t('In Lightning')}
          value={formatPart(split.lightning)}
          swatch='bg-accent'
          align='end'
        />
      </View>
    </View>
  )
}

const ALIGN = { start: 'items-start', center: 'items-center', end: 'items-end' } as const

/** One part: its swatch and label over its amount. */
function Part({
  label,
  value,
  swatch,
  align,
  suffix,
}: {
  label: string
  value: string
  /** The fill it is drawn in, such as `bg-accent`. */
  swatch: string
  align: keyof typeof ALIGN
  suffix?: ReactNode
}) {
  return (
    <View className={ALIGN[align]} accessible accessibilityLabel={`${label} ${value}`}>
      <View className='flex-row items-center gap-1.5'>
        <View className={cn('size-2 rounded-full', swatch)} />
        <UiText variant='body-small' className='text-muted' numberOfLines={1}>
          {label}
        </UiText>
        {suffix}
      </View>
      <UiText
        variant='body-small'
        className='text-foreground font-medium tabular-nums'
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </UiText>
    </View>
  )
}
