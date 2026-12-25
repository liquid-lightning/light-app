import { useLayoutEffect, useRef, useState } from 'react'
import { View, type ViewInstance } from 'react-native'
import Animated from 'react-native-reanimated'

import { useAssetTotal } from '@/app-screens/app/screens/Home/hooks/use-asset-total'
import type { Token } from '@/app-screens/app/screens/Home/tokens'
import { SHARED_MOVE } from '@/theme/shared-transition'
import { cn } from '@/theme/utils'
import { UiText } from '@/ui/UiText'

type Props = {
  token: Token
  /** Where it sits in its slot's width. */
  align: 'start' | 'center'
}

/**
 * A token's total and its unit in display numerals, on one line; it moves between Home's gauge and
 * the asset's page, once on each. A long one is scaled down to its slot rather than set in smaller
 * type, so it can grow or shrink on the way.
 */
export function AssetAmount({ token, align }: Props) {
  const { total, unit } = useAssetTotal(token)
  const slotRef = useRef<ViewInstance>(null)
  const lineRef = useRef<ViewInstance>(null)
  const [scale, setScale] = useState(1)

  const fit = () => {
    const slotWidth = slotRef.current?.offsetWidth ?? 0
    const lineWidth = lineRef.current?.offsetWidth ?? 0

    if (slotWidth > 0 && lineWidth > 0) setScale(Math.min(1, slotWidth / lineWidth))
  }

  // Before the first paint: the total never shows at a size it does not keep.
  useLayoutEffect(fit, [total, unit])

  return (
    <View
      ref={slotRef}
      onLayout={fit}
      className={cn('flex-row', align === 'center' ? 'justify-center' : 'justify-start')}
    >
      <Animated.View
        sharedTransitionTag={`asset-amount-${token.id}`}
        sharedTransitionStyle={SHARED_MOVE}
        style={{
          flexShrink: 0,
          transform: [{ scale }],
          transformOrigin: align === 'center' ? 'bottom' : 'bottom left',
        }}
      >
        <View ref={lineRef} onLayout={fit} className='flex-row items-baseline gap-1.5'>
          <UiText variant='amount-display' numberOfLines={1}>
            {total}
          </UiText>
          <UiText variant='title-medium' className='text-muted font-normal' numberOfLines={1}>
            {unit}
          </UiText>
        </View>
      </Animated.View>
    </View>
  )
}
