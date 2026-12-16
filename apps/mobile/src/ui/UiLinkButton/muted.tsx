import { LinkButton } from 'heroui-native'
import type { ComponentProps, ReactNode } from 'react'

type Props = Omit<ComponentProps<typeof LinkButton>, 'children'> & {
  /** The label. */
  children: string
  /** Before the label, such as an icon in the same muted colour. */
  leading?: ReactNode
}

/** A secondary text action, such as "Cancel" or a way out, in the muted colour. */
export default function UiLinkButtonMuted({ children, leading, ...rest }: Props) {
  return (
    <LinkButton {...rest}>
      {leading}
      <LinkButton.Label className='text-muted'>{children}</LinkButton.Label>
    </LinkButton>
  )
}
