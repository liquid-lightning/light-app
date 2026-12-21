import { Button } from 'heroui-native'
import type { ComponentProps } from 'react'

import { cn } from '@/theme/utils'

// Omits per member of Button's props union, so its feedback variants stay distinct.
type ButtonPropsWithoutVariant<P = ComponentProps<typeof Button>> = P extends unknown
  ? Omit<P, 'variant'>
  : never

/**
 * The night scene's primary action: a foreground-colored pill with a
 * background-colored label (white on the dark onboarding screens). A plain
 * text child becomes the label; compose `Button.Label` with
 * `className='text-background'` for anything else.
 *
 * Disabled, the pill turns a solid muted fill instead of going translucent,
 * so nothing behind it shows through, also while it moves between screens.
 */
export default function UiButtonForeground({
  className,
  children,
  ...rest
}: ButtonPropsWithoutVariant) {
  return (
    <Button
      {...rest}
      variant='primary'
      className={cn('bg-foreground disabled:bg-muted disabled:opacity-100', className)}
    >
      {typeof children === 'string' ? (
        <Button.Label className='text-background'>{children}</Button.Label>
      ) : (
        children
      )}
    </Button>
  )
}
