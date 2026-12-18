import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { cn } from '@/theme/utils'

/** Our share of a channel's liquidity against the peer's, as a bar (light-app `ChannelsTab.kt`). */
export function LiquidityBar({
  ours,
  theirs,
  className,
}: {
  ours: bigint
  theirs: bigint
  className?: string
}) {
  const { t } = useTranslation()
  const outboundShare = ours + theirs > 0n ? Number((ours * 100n) / (ours + theirs)) : 0

  return (
    <View
      className={cn('bg-default h-2 flex-row overflow-hidden rounded-full', className)}
      accessibilityRole='progressbar'
      accessibilityLabel={t('Outbound share')}
      accessibilityValue={{ min: 0, max: 100, now: outboundShare }}
    >
      <View className='bg-accent h-full' style={{ width: `${outboundShare}%` }} />
    </View>
  )
}
