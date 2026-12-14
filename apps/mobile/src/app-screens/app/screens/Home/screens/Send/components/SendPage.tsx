import type { PropsWithChildren, ReactNode } from 'react'
import { View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'

import { useAppPaddings } from '@/theme/utils'

type Props = PropsWithChildren<{
  /** The step's actions, right after the content and above the keyboard. */
  footer: ReactNode
}>

/** The frame every send step renders in. */
export function SendPage({ footer, children }: Props) {
  const appPaddings = useAppPaddings()

  return (
    <View className='bg-background flex-1'>
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps='handled'
        // The system insets the content by the header, the safe area and the tab
        // bar, outside the content: content stretched to the screen's height
        // would overflow it by those insets, so the actions follow the content.
        contentInsetAdjustmentBehavior='automatic'
        style={{ flex: 1 }}
        contentContainerStyle={{
          gap: 24,
          paddingTop: 16,
          paddingBottom: 16,
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
        }}
      >
        {children}
        <View className='gap-3'>{footer}</View>
      </KeyboardAwareScrollView>
    </View>
  )
}
