import type { AssetId } from '@repo/wallet-core'

import { GeneratedAvatar } from '@/common/GeneratedAvatar'
import { avatarStyleStore } from '@/store/modules/avatar-style'

// A rounded square, so an asset never reads as a person's avatar.
const RADIUS = 0.28

type Props = {
  /** The asset drawn: the same asset always draws the same icon. */
  assetId: AssetId
  size: number
}

/**
 * An asset's icon until assets have logos: an image generated from its id in the style picked in
 * Settings. The symbol beside it names the asset, so the icon is hidden from screen readers.
 */
export function AssetIcon({ assetId, size }: Props) {
  const chosenStyle = avatarStyleStore.useStore(state => state.style)

  return (
    <GeneratedAvatar
      seed={assetId}
      name=''
      size={size}
      // An asset ID has no initial to show.
      avatarStyle={chosenStyle === 'initials' ? 'rings' : chosenStyle}
      radius={RADIUS}
    />
  )
}
