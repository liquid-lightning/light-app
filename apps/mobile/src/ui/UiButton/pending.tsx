import { Button, Spinner } from 'heroui-native'
import type { ComponentProps, ReactNode } from 'react'
import { useCSSVariable } from 'uniwind'

type Variant = NonNullable<ComponentProps<typeof Button>['variant']>

// Solid buttons need the spinner in their foreground colour; the rest keep its default.
const SPINNER_COLOR_VARIABLES: Partial<Record<Variant, string>> = {
  primary: '--accent-foreground',
  danger: '--danger-foreground',
}

// Omits per member of Button's props union, so its feedback variants stay distinct.
type ButtonPropsWithoutChildren<P = ComponentProps<typeof Button>> = P extends unknown
  ? Omit<P, 'children'>
  : never

type Props = ButtonPropsWithoutChildren & {
  isPending: boolean
  /** The label, beside a spinner while pending. */
  children: ReactNode
}

/** A button that shows a spinner before its label while its action runs. */
export default function UiButtonPending({
  isPending,
  variant = 'primary',
  children,
  ...rest
}: Props) {
  const colorVariable = SPINNER_COLOR_VARIABLES[variant]
  const spinnerColor = useCSSVariable(colorVariable ?? '--accent-foreground')

  return (
    <Button {...rest} variant={variant}>
      {isPending && <Spinner size='sm' color={colorVariable ? String(spinnerColor) : undefined} />}
      <Button.Label>{children}</Button.Label>
    </Button>
  )
}
