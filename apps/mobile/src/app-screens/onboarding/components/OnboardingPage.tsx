import { useHeaderHeight } from 'expo-router/react-navigation'
import type { PropsWithChildren, ReactNode } from 'react'
import { View } from 'react-native'

import { useAppPaddings } from '@/theme/utils'
import { UiPage } from '@/ui/UiPage'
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
    <UiPage
      isKeyboardAware
      contentInsetAdjustmentBehavior='never'
      // The actions sit at the bottom of the screen once the content is shorter than it.
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: headerHeight + 8,
        paddingBottom: appPaddings.bottom + 8,
      }}
      className='grow gap-0'
      footer={footer}
      footerClassName='mt-auto pt-8'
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
    </UiPage>
  )
}
