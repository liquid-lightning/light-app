import { Avatar, Style } from '@dicebear/core'
import rings from '@dicebear/styles/rings.json'
import type { AssetId } from '@repo/wallet-core'
import { Avatar as HeroAvatar } from 'heroui-native'
import { useMemo } from 'react'
import { SvgXml } from 'react-native-svg'

// DiceBear "Rings" (CC0) in the app's restrained palette: Current Blue and its neighbours, and
// zinc. Raw values, like the QR code's: the image is drawn as SVG, outside the theme's classes.
const RING_COLORS = [
  '#0485f7',
  '#2f6fe0',
  '#4b5fd1',
  '#1c8fc4',
  '#3a7bd5',
  '#5a8fe8',
  '#3f3f46',
  '#52525b',
  '#71717a',
  '#a1a1aa',
]

const RINGS = new Style(rings)

// A rounded square, so an asset never reads as a person's avatar.
const RADIUS = 0.28

type Props = {
  /** The asset drawn: the same asset always draws the same icon. */
  assetId: AssetId
  size: number
}

/**
 * An asset's icon until assets have logos: an image generated from its id, on the control fill.
 * The symbol beside it names the asset, so the icon is hidden from screen readers.
 */
export function AssetIcon({ assetId, size }: Props) {
  const xml = useMemo(
    () => new Avatar(RINGS, { seed: assetId, size, ringColor: RING_COLORS }).toString(),
    [assetId, size],
  )

  return (
    <HeroAvatar
      alt=''
      variant='soft'
      color='default'
      // The image is there from the first frame; another asset's icon swaps without a fade.
      animation='disable-all'
      accessibilityElementsHidden
      importantForAccessibility='no-hide-descendants'
      style={{ width: size, height: size, borderRadius: size * RADIUS }}
    >
      <HeroAvatar.Fallback>
        <SvgXml xml={xml} width={size} height={size} />
      </HeroAvatar.Fallback>
    </HeroAvatar>
  )
}
