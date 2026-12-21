import { Button, Spinner } from 'heroui-native'
import type { ComponentProps, ReactNode } from 'react'
import { useCSSVariable } from 'uniwind'

type Variant = NonNullable<ComponentProps<typeof Button>['variant']>

// Solid buttons need the spinner in their foreground colour, and a soft danger
// button in its label's red; the rest keep its default.
const SPINNER_COLOR_VARIABLES: Partial<Record<Variant, string>> = {
  primary: '--accent-foreground',
  danger: '--danger-foreground',
  'danger-soft': '--danger',
}

// Omits per member of Button's props union, so its feedback variants stay distinct.
type ButtonPropsWithoutChildren<P = ComponentProps<typeof Button>> = P extends unknown
  ? Omit<P, 'children'>
  : never

type Props = ButtonPropsWithoutChildren & {
  isPending: boolean
  /** The label, beside a spinner while pending. */
  children: ReactNode
  /** The label while pending, such as "Saving…"; the label itself unless set. */
  pendingLabel?: string
}

/**
 * A button that shows a spinner before its label while its action runs, and
 * is disabled meanwhile; `isDisabled` adds the caller's own conditions.
 */
export default function UiButtonPending({
  isPending,
  isDisabled = false,
  pendingLabel,
  variant = 'primary',
  children,
  ...rest
}: Props) {
  const colorVariable = SPINNER_COLOR_VARIABLES[variant]
  const spinnerColor = useCSSVariable(colorVariable ?? '--accent-foreground')

  const label = (() => {
    if (isPending && pendingLabel !== undefined) return pendingLabel

    return children
  })()

  return (
    <Button {...rest} variant={variant} isDisabled={isPending || isDisabled}>
      {isPending && <Spinner size='sm' color={colorVariable ? String(spinnerColor) : undefined} />}
      <Button.Label>{label}</Button.Label>
    </Button>
  )
}
