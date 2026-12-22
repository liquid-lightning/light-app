import type { ChainRecord } from '@repo/wallet-core'
import { TriangleExclamationPointIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { AssetGauge, gaugeHeightOf } from './AssetGauge'
type Props = {
  chain: ChainRecord
  /** The gauge's width. */
  width: number
}

/**
 * A network's slide when its wallet sync failed with nothing read yet: the empty gauge, and that
 * the sync goes on inside it (the holdings read again sooner while a source failed).
 */
export function ErrorSlide({ chain, width }: Props) {
  const { t } = useTranslation()

  return (
    <View className='items-center'>
      <View style={{ width, height: gaugeHeightOf(width) }}>
        <AssetGauge width={width} walletShare={null} />
        <View
          accessibilityRole='alert'
          className='absolute inset-x-0 bottom-1 items-center gap-2 px-12'
        >
          <UiLucideIcon as={TriangleExclamationPointIcon} size={22} className='text-warning' />
          <UiText variant='body-medium' className='text-muted text-center' numberOfLines={2}>
            {t("Couldn't sync {{network}}. Retrying…", { network: chain.name })}
          </UiText>
        </View>
      </View>
    </View>
  )
}
