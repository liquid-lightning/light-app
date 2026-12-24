import { Button } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ComponentProps } from 'react'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

// Omits per member of Button's props union, so its feedback variants stay distinct.
type ButtonPropsWithoutChildren<P = ComponentProps<typeof Button>> = P extends unknown
  ? Omit<P, 'children' | 'variant'>
  : never

type Props = ButtonPropsWithoutChildren & {
  icon: LucideIcon
  children: string
}

/** A destructive action at a page's end: quiet until pressed, as its confirmation is what warns. */
export default function UiButtonGhostDanger({ icon, children, ...rest }: Props) {
  return (
    <Button {...rest} variant='ghost'>
      <UiLucideIcon as={icon} size={18} className='text-danger' />
      <Button.Label className='text-danger'>{children}</Button.Label>
    </Button>
  )
}
