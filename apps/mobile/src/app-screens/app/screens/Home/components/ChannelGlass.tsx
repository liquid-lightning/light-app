import type { Msat } from '@repo/wallet-core'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { type MsatDisplayAsset, useMsatFormat } from '@/common/lightning/use-msat-format'
import { cn } from '@/theme/utils'
import { UiDeboss } from '@/ui/UiDeboss'
import { UiText } from '@/ui/UiText'

// The groove's height, and its fills' inset from the walls and from each other.
const HEIGHT = 24
const INSET = 3
// A share too small to see still reads as a round fill.
const MIN_FILL = HEIGHT - INSET * 2

type Props = {
  asset: MsatDisplayAsset
  /** What can be paid from it now. */
  canSend: Msat
  /** What it can be paid: the provider's side, room and not money. */
  canReceive: Msat
  /** The last known figures, unusable now. */
  isStale?: boolean
}

/**
 * Lightning's money as a glass pressed into the card: what is yours to pay fills it, the room to
 * be paid is the dashed rest. Each payment sent increases what can be received.
 */
export function ChannelGlass({ asset, canSend, canReceive, isStale = false }: Props) {
  const { t } = useTranslation()
  const { format, isHidden } = useMsatFormat()
  const send = BigInt(canSend)
  const whole = send + BigInt(canReceive)
  const sendShare = whole === 0n ? 0 : Number((send * 10_000n) / whole) / 10_000

  return (
    <View className='gap-3'>
      {/* The two figures under it say what it draws. */}
      <View accessibilityElementsHidden importantForAccessibility='no-hide-descendants'>
        <UiDeboss
          depth='medium'
          on='raised'
          className='flex-row'
          style={{ height: HEIGHT, padding: INSET, gap: INSET }}
        >
          {/* Hidden amounts hide their split too: the glass stays empty. */}
          {!isHidden && send > 0n && (
            <View
              className={cn('bg-accent rounded-full', isStale && 'opacity-30')}
              style={{ flexGrow: sendShare, flexBasis: 0, minWidth: MIN_FILL }}
            />
          )}
          {!isHidden && whole > send && (
            <View
              className={cn(
                'border-accent rounded-full border border-dashed',
                isStale && 'opacity-30',
              )}
              style={{ flexGrow: 1 - sendShare, flexBasis: 0, minWidth: MIN_FILL }}
            />
          )}
        </UiDeboss>
      </View>
      <View className='flex-row justify-between gap-4'>
        <Figure
          label={t('Can send')}
          value={format(canSend, asset)}
          swatch={<View className='bg-accent size-2 rounded-full' />}
        />
        <Figure
          label={t('Can receive')}
          value={format(canReceive, asset)}
          swatch={<View className='border-accent size-2 rounded-full border border-dashed' />}
          isEnd
        />
      </View>
      <UiText variant='body-small' className='text-muted'>
        {t('Each payment you send increases the amount you can receive.')}
      </UiText>
    </View>
  )
}

function Figure({
  label,
  value,
  swatch,
  isEnd = false,
}: {
  label: string
  value: string
  swatch: ReactNode
  isEnd?: boolean
}) {
  return (
    <View className={cn('shrink gap-0.5', isEnd && 'items-end')} accessible>
      <View className='flex-row items-center gap-1.5'>
        {swatch}
        <UiText variant='body-small' className='text-muted'>
          {label}
        </UiText>
      </View>
      <UiText
        variant='title-medium'
        className='tabular-nums'
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </UiText>
    </View>
  )
}
