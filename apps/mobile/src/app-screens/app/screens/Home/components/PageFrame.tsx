import { type PropsWithChildren, type ReactNode, useState } from 'react'
import { RefreshControl, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'

import { useAppPaddings } from '@/theme/utils'

type Props = PropsWithChildren<{
  /** The page's actions, right after the content and above the keyboard. */
  footer?: ReactNode
  /** Pull to refresh reads the page's data again (light-app `Components.kt:76`). */
  onRefresh?: () => Promise<unknown>
}>

/** The scrolling frame of a Home page below the overview: a send step, a Lightning page. */
export function PageFrame({ footer, onRefresh, children }: Props) {
  const appPaddings = useAppPaddings()
  // Only a pull spins, not the queries' own polling and refetches.
  const [isRefreshing, setIsRefreshing] = useState(false)

  const refresh = () => {
    if (!onRefresh) return

    setIsRefreshing(true)
    void onRefresh().finally(() => setIsRefreshing(false))
  }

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
        refreshControl={
          onRefresh && <RefreshControl refreshing={isRefreshing} onRefresh={refresh} />
        }
      >
        {children}
        {footer && <View className='gap-3'>{footer}</View>}
      </KeyboardAwareScrollView>
    </View>
  )
}
