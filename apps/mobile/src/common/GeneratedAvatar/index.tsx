import { Avatar } from 'heroui-native'
import { useMemo } from 'react'
import { SvgXml } from 'react-native-svg'

import { type AvatarStyle, avatarStyleStore } from '@/store/modules/avatar-style'
import { UiText } from '@/ui/UiText'

import { generatedImage } from './generated-image'

type Props = {
  /** What it stands for: the same seed always draws the same image. */
  seed: string
  /** Its first letter shows in the Initials style. */
  name: string
  size: number
  /** The style in Settings unless set. */
  avatarStyle?: AvatarStyle
  /** A corner radius as a share of the size; round unless set. */
  radius?: number
}

/**
 * A picture generated from `seed`, in the style picked in Settings. The name beside it says
 * whose it is, so it is hidden from screen readers.
 */
export function GeneratedAvatar({ seed, name, size, avatarStyle, radius = 0.5 }: Props) {
  const chosenStyle = avatarStyleStore.useStore(state => state.style)
  const style = avatarStyle ?? chosenStyle
  const xml = useMemo(
    () => (style === 'initials' ? null : generatedImage(style, seed, size)),
    [style, seed, size],
  )

  return (
    <Avatar
      alt=''
      variant='soft'
      color='default'
      // The image is there from the first frame; another seed's image swaps without a fade.
      animation='disable-all'
      accessibilityElementsHidden
      importantForAccessibility='no-hide-descendants'
      style={{ width: size, height: size, borderRadius: size * radius }}
    >
      <Avatar.Fallback>
        {(() => {
          if (xml !== null) return <SvgXml xml={xml} width={size} height={size} />

          return (
            <UiText
              className='text-foreground font-medium'
              style={{ fontSize: size * 0.4, lineHeight: size * 0.5 }}
              allowFontScaling={false}
            >
              {name.charAt(0).toUpperCase()}
            </UiText>
          )
        })()}
      </Avatar.Fallback>
    </Avatar>
  )
}
