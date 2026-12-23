import { Button } from 'heroui-native'
import type { ComponentProps } from 'react'

import { cn } from '@/theme/utils'

// Omits per member of Button's props union, so its feedback variants stay distinct.
type ButtonPropsWithoutVariant<P = ComponentProps<typeof Button>> = P extends unknown
  ? Omit<P, 'variant'>
  : never

/**
 * The main button where something can show through it, or it moves between screens (onboarding,
 * Home's capsule): disabled, it turns a solid muted fill instead of going translucent.
 */
export default function UiButtonForeground({ className, ...rest }: ButtonPropsWithoutVariant) {
  return (
    <Button
      {...rest}
      variant='primary'
      className={cn('disabled:bg-muted disabled:opacity-100', className)}
    />
  )
}
