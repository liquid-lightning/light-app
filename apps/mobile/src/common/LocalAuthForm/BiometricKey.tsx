import { Pressable, View } from 'react-native'
import { useUniwind } from 'uniwind'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { useBiometricMethod } from './use-biometric-method'

// The passcode wells' press at the key's size (The Deboss Rule): lit from the
// top-left, so the upper-left wall falls into shadow and the lower-right edge
// catches the light. A press sinks the key a little deeper.
const KEY = {
  paper: {
    floor: 'rgba(0, 0, 0, 0.035)',
    walls:
      'inset 3px 5px 6px rgba(0, 0, 0, 0.22), inset -1.5px -2px 1.5px rgba(255, 255, 255, 0.95)',
    pressed:
      'inset 4px 7px 10px rgba(0, 0, 0, 0.3), inset -1.5px -2px 1.5px rgba(255, 255, 255, 0.95)',
  },
  card: {
    floor: 'rgba(255, 255, 255, 0.015)',
    walls: 'inset 3px 5px 6px rgba(0, 0, 0, 0.9), inset -1.5px -2px 4px rgba(255, 255, 255, 0.18)',
    pressed: 'inset 4px 7px 10px rgba(0, 0, 0, 1), inset -1.5px -2px 4px rgba(255, 255, 255, 0.14)',
  },
}

type Props = {
  /** What a press does, such as "Unlock with Face ID"; shown under the key. */
  action: string
  onPress: () => void
}

/**
 * The device's biometric method as one round key pressed into the page, its
 * action under it. The same key sets the method up and later opens the wallet
 * with it.
 */
export function BiometricKey({ action, onPress }: Props) {
  const { theme } = useUniwind()
  const press = theme === 'dark' ? KEY.card : KEY.paper
  const { Icon } = useBiometricMethod()

  return (
    <View className='items-center'>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={action}
        onPress={onPress}
        className='size-[120px] items-center justify-center rounded-full'
        style={{ backgroundColor: press.floor }}
      >
        {({ pressed }) => (
          <>
            <UiLucideIcon as={Icon} className='text-foreground' size={44} strokeWidth={1.5} />
            <View
              pointerEvents='none'
              className='absolute inset-0 rounded-full'
              style={{ boxShadow: pressed ? press.pressed : press.walls }}
            />
          </>
        )}
      </Pressable>
      {/* The key's name, under it; the key itself carries it for screen readers. */}
      <UiText
        variant='body-large'
        className='mt-4 font-medium'
        importantForAccessibility='no'
        accessibilityElementsHidden
      >
        {action}
      </UiText>
    </View>
  )
}
