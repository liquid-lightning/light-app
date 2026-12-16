import { LinkButton } from 'heroui-native'
import type { ComponentProps } from 'react'

type Props = Omit<ComponentProps<typeof LinkButton>, 'children'> & {
  /** The label. */
  children: string
}

/** A text action offered as an alternative, in the accent colour. */
export default function UiLinkButtonAccent({ children, ...rest }: Props) {
  return (
    <LinkButton {...rest}>
      <LinkButton.Label className='text-accent'>{children}</LinkButton.Label>
    </LinkButton>
  )
}
