import { Avatar } from 'heroui-native'
import type { ComponentProps } from 'react'

type Props = Omit<ComponentProps<typeof Avatar>, 'alt' | 'children'> & {
  /** Named by `alt`; its first letter is the fallback. */
  name: string
}

/** An avatar showing the first letter of a name. */
export default function UiAvatarInitial({ name, ...rest }: Props) {
  return (
    <Avatar color='default' {...rest} alt={name}>
      <Avatar.Fallback>{name.charAt(0).toUpperCase()}</Avatar.Fallback>
    </Avatar>
  )
}
