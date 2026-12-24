import type { AssetId } from '@repo/wallet-core'
import { View } from 'react-native'
import Animated from 'react-native-reanimated'

import { AssetIcon } from '@/common/AssetIcon'
import { SHARED_MOVE } from '@/theme/shared-transition'

// Drawn at the size of the asset's page, the larger one, and scaled down elsewhere.
const FULL_SIZE = 48

type Props = {
  assetId: AssetId
  /** Up to 48. */
  size: number
}

/** An asset's icon that moves between Home and the asset's page; once on each. */
export function SharedAssetIcon({ assetId, size }: Props) {
  return (
    <View className='items-center justify-center' style={{ width: size, height: size }}>
      <Animated.View
        sharedTransitionTag={`asset-icon-${assetId}`}
        sharedTransitionStyle={SHARED_MOVE}
        style={{
          width: FULL_SIZE,
          height: FULL_SIZE,
          flexShrink: 0,
          transform: [{ scale: size / FULL_SIZE }],
        }}
      >
        <AssetIcon assetId={assetId} size={FULL_SIZE} />
      </Animated.View>
    </View>
  )
}
