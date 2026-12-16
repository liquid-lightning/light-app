import * as Slot from '@rn-primitives/slot'
import { Button, Popover, Spinner, usePopover } from 'heroui-native'
import { type ComponentProps, createContext, ReactNode, useContext } from 'react'
import { type ViewProps, View } from 'react-native'

import { cn } from '@/theme/utils'

/**
 * @example
 *
 * <UiSubmittingButton>
    <UiSubmittingButtonTrigger asChild>
      <Button
        onPress={e => {
          e.preventDefault()
        }}
      >
        Show
      </Button>
    </UiSubmittingButtonTrigger>

    <UiSubmittingButtonContent>
      <UiSubmittingButtonContentBody>
        <UiSubmittingButtonConfirm
          onPress={() => {
            emitter.emit('success', {
              message: 'Accepted',
            })
          }}
        />
        <UiSubmittingButtonCancel
          onPress={() => {
            emitter.emit('error', {
              message: 'Denied',
            })
          }}
        />
      </UiSubmittingButtonContentBody>
    </UiSubmittingButtonContent>
  </UiSubmittingButton>
 */

type UiSubmittingButtonContextValue = {
  isSubmitting?: boolean
  disabled?: boolean
}

const UiSubmittingButtonContext = createContext<UiSubmittingButtonContextValue | null>(null)

function useUiSubmittingButtonContext() {
  const context = useContext(UiSubmittingButtonContext)
  if (!context) {
    throw new Error('UiSubmittingButton compound components must be used within UiSubmittingButton')
  }
  return context
}

function UiSubmittingButton({
  children,

  isSubmitting,
  disabled,

  ...rest
}: {
  isSubmitting?: boolean
  disabled?: boolean
} & ComponentProps<typeof Popover>) {
  return (
    <UiSubmittingButtonContext value={{ isSubmitting, disabled }}>
      <Popover {...rest}>{children}</Popover>
    </UiSubmittingButtonContext>
  )
}

function UiSubmittingButtonTrigger({
  isDisabled,
  ...props
}: ComponentProps<typeof Popover.Trigger>) {
  const context = useUiSubmittingButtonContext()

  return (
    <Popover.Trigger
      {...props}
      isDisabled={context.isSubmitting || isDisabled || context.disabled}
    />
  )
}

function UiSubmittingButtonIndicator() {
  const context = useUiSubmittingButtonContext()

  return <>{context.isSubmitting && <Spinner />}</>
}

function UiSubmittingButtonContent(
  props: Omit<ComponentProps<typeof Popover.Content>, 'presentation'>,
) {
  return (
    <Popover.Portal>
      <Popover.Overlay className='bg-background/80' />
      {/* FIXME */}
      {/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */}
      {/* @ts-ignore */}
      <Popover.Content presentation='bottom-sheet' {...props} />
    </Popover.Portal>
  )
}

function UiSubmittingButtonContentBody(props: ViewProps) {
  return <View {...props} className={cn('flex gap-4', props.className)} />
}

type UiSubmittingButtonCancelProps =
  | ({ asChild?: false; children?: ReactNode } & ComponentProps<typeof Button>)
  | ({ asChild: true; children?: ReactNode } & ComponentProps<typeof Slot.Pressable>)

function UiSubmittingButtonCancel(allProps: UiSubmittingButtonCancelProps) {
  const { asChild = false, children = 'Cancel', className, ...restProps } = allProps

  const { onOpenChange } = usePopover()

  if (asChild) {
    const { onPress, ...props } = restProps as ComponentProps<typeof Slot.Pressable>
    return (
      <Slot.Pressable
        className={className ?? 'flex-1'}
        onPress={e => {
          if (onPress && typeof onPress === 'function') {
            onPress(e)
          }
          onOpenChange(false)
        }}
        {...props}
      >
        {children}
      </Slot.Pressable>
    )
  }

  const { onPress, ...props } = restProps as ComponentProps<typeof Button>
  return (
    <Button
      className={className ?? 'flex-1'}
      variant='danger-soft'
      onPress={e => {
        if (onPress && typeof onPress === 'function') {
          onPress(e)
        }
        onOpenChange(false)
      }}
      {...props}
    >
      {children}
    </Button>
  )
}

type UiSubmittingButtonConfirmProps =
  | ({ asChild?: false; children?: ReactNode } & ComponentProps<typeof Button>)
  | ({ asChild: true; children?: ReactNode } & ComponentProps<typeof Slot.Pressable>)

function UiSubmittingButtonConfirm(allProps: UiSubmittingButtonConfirmProps) {
  const { asChild = false, children = 'Confirm', className, ...restProps } = allProps
  const { onOpenChange } = usePopover()

  if (asChild) {
    const { onPress, ...props } = restProps as ComponentProps<typeof Slot.Pressable>
    return (
      <Slot.Pressable
        className={className ?? 'flex-1'}
        onPress={e => {
          if (onPress && typeof onPress === 'function') {
            onPress(e)
          }
          onOpenChange(false)
        }}
        {...props}
      >
        {children}
      </Slot.Pressable>
    )
  }

  const { onPress, ...props } = restProps as ComponentProps<typeof Button>
  return (
    <Button
      className={className ?? 'flex-1'}
      onPress={e => {
        if (onPress && typeof onPress === 'function') {
          onPress(e)
        }
        onOpenChange(false)
      }}
      {...props}
    >
      {children}
    </Button>
  )
}

export {
  UiSubmittingButton,
  UiSubmittingButtonCancel,
  UiSubmittingButtonConfirm,
  UiSubmittingButtonContent,
  UiSubmittingButtonContentBody,
  UiSubmittingButtonIndicator,
  UiSubmittingButtonTrigger,
}
