import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'

import { cn } from '@/theme/utils'
import UiButtonForeground from '@/ui/UiButton/foreground'
import { UiDeboss } from '@/ui/UiDeboss'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

import { useBiometricMethod } from './use-biometric-method'

type Props = {
  /** The main button's label, such as "Unlock with Face ID". */
  action: string
  onPress: () => void
  /** The other way out, under the button. */
  footer?: ReactNode
  /** Leaves the button's and the footer's place empty, so the mark holds still when they show. */
  areActionsHidden?: boolean
}

/**
 * The device's biometric method: its mark pressed into the page and the main
 * button under it. The same pair sets the method up and later opens the wallet
 * with it.
 */
export function BiometricKey({ action, onPress, footer, areActionsHidden = false }: Props) {
  const { Icon } = useBiometricMethod()

  return (
    <View className='items-center gap-8 self-stretch'>
      {/* The button names the action; the mark takes a tap too, as the system's Face ID glyph does. */}
      <Pressable accessible={false} onPress={onPress} className='rounded-full'>
        {({ pressed }) => (
          <UiDeboss
            depth='deep'
            isPressed={pressed}
            className='size-[120px] items-center justify-center'
          >
            <UiLucideIcon as={Icon} className='text-foreground' size={44} strokeWidth={1.5} />
          </UiDeboss>
        )}
      </Pressable>
      <View
        className={cn('gap-5 self-stretch', areActionsHidden && 'opacity-0')}
        pointerEvents={areActionsHidden ? 'none' : 'auto'}
        accessibilityElementsHidden={areActionsHidden}
        importantForAccessibility={areActionsHidden ? 'no-hide-descendants' : 'auto'}
      >
        <UiButtonForeground size='lg' onPress={onPress}>
          {action}
        </UiButtonForeground>
        {footer}
      </View>
    </View>
  )
}
