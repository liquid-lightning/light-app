import type { PropsWithChildren, ReactNode } from 'react'
import { ScrollView, View } from 'react-native'

import { useAppPaddings } from '@/theme/utils'

type Props = PropsWithChildren<{
  /** The page's actions, right after the content. */
  footer: ReactNode
}>

/** The frame the gate and the phrase render in. */
export function RecoveryPhrasePage({ footer, children }: Props) {
  const appPaddings = useAppPaddings()

  return (
    <ScrollView
      className='bg-background flex-1'
      // The system insets the content by the header, the safe area and the tab
      // bar, outside the content: content stretched to the screen's height
      // would overflow it by those insets, so the actions follow the content.
      contentInsetAdjustmentBehavior='automatic'
      contentContainerClassName='gap-4 py-4'
      contentContainerStyle={{ paddingHorizontal: appPaddings.left }}
    >
      {children}
      <View className='gap-3 pt-4'>{footer}</View>
    </ScrollView>
  )
}
