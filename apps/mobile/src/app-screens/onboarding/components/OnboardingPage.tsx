import { useHeaderHeight } from 'expo-router/react-navigation'
import type { PropsWithChildren, ReactNode } from 'react'
import { View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'

import { useAppPaddings } from '@/theme/utils'
import { UiText } from '@/ui/UiText'

type Props = PropsWithChildren<{
  title: string
  description?: string
  footer: ReactNode
}>

/** The phrase steps' frame: a title, the step's content, and actions kept above the keyboard. */
export function OnboardingPage({ title, description, footer, children }: Props) {
  const appPaddings = useAppPaddings()
  // The native header is translucent on iOS and lays over the content, so the
  // content starts below it (its height already includes the status bar).
  const headerHeight = useHeaderHeight()

  return (
    <KeyboardAwareScrollView
      bottomOffset={24}
      keyboardShouldPersistTaps='handled'
      style={{ flex: 1 }}
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: headerHeight + 8,
        paddingLeft: appPaddings.left,
        paddingRight: appPaddings.right,
        paddingBottom: appPaddings.bottom + 8,
      }}
    >
      <View className='mb-6 gap-2'>
        <UiText variant='headline-small'>{title}</UiText>
        {description !== undefined && (
          <UiText variant='body-medium' className='text-muted'>
            {description}
          </UiText>
        )}
      </View>

      <View className='gap-4'>{children}</View>

      <View className='mt-auto gap-3 pt-8'>{footer}</View>
    </KeyboardAwareScrollView>
  )
}
