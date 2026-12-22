import { useHeaderHeight } from 'expo-router/react-navigation'
import { type PropsWithChildren, type ReactNode, useState } from 'react'
import { View } from 'react-native'
import { KeyboardStickyView } from 'react-native-keyboard-controller'

import { useAppPaddings } from '@/theme/utils'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

type Props = PropsWithChildren<{
  title: string
  /** Muted text under the title; nest a `UiText` with `text-foreground` to stress a part. */
  description?: ReactNode
  footer: ReactNode
}>

/** The phrase steps' frame: a title, the step's content, and actions at the bottom that ride up with the keyboard. */
export function OnboardingPage({ title, description, footer, children }: Props) {
  const appPaddings = useAppPaddings()
  // The native header is translucent on iOS and lays over the content, so the
  // content starts below it (its height already includes the status bar).
  const headerHeight = useHeaderHeight()
  // Measured, so a field the keyboard brings into view clears the actions above it.
  const [footerHeight, setFooterHeight] = useState(0)

  return (
    <View className='bg-background flex-1'>
      <UiPage
        isKeyboardAware
        keyboardBottomOffset={footerHeight - appPaddings.bottom + 16}
        contentInsetAdjustmentBehavior='never'
        contentContainerStyle={{ paddingTop: headerHeight + 8 }}
        className='gap-0'
      >
        <View className='readable-column'>
          <View className='mb-6 gap-2.5'>
            {/* The brand headline of onboarding, as on Intro. */}
            <UiText
              role='heading'
              className='font-display text-[28px] leading-[34px] tracking-[-0.7px]'
            >
              {title}
            </UiText>
            {description !== undefined && (
              <UiText variant='body-medium' className='text-muted'>
                {description}
              </UiText>
            )}
          </View>

          <View className='gap-4'>{children}</View>
        </View>
      </UiPage>

      {/* Over the keyboard the safe-area padding is not needed: the actions sit just above it. */}
      <KeyboardStickyView offset={{ opened: appPaddings.bottom }}>
        {/* Opaque: a long form scrolls under the actions while the keyboard is up. */}
        <View
          onLayout={event => setFooterHeight(event.nativeEvent.layout.height)}
          className='bg-background pt-4'
          style={{
            paddingLeft: appPaddings.left,
            paddingRight: appPaddings.right,
            paddingBottom: appPaddings.bottom + 8,
          }}
        >
          <View className='readable-column gap-3'>{footer}</View>
        </View>
      </KeyboardStickyView>
    </View>
  )
}
