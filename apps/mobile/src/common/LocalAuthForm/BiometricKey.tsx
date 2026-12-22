import { Pressable, View } from 'react-native'

import { UiDeboss } from '@/ui/UiDeboss'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { useBiometricMethod } from './use-biometric-method'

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
  const { Icon } = useBiometricMethod()

  return (
    <View className='items-center'>
      {/* The passcode wells' press at the key's size; a press sinks it a little deeper. */}
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={action}
        onPress={onPress}
        className='rounded-full'
      >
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
