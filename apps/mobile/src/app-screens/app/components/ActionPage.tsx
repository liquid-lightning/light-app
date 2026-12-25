import type { ReactNode } from 'react'
import { View } from 'react-native'
import { KeyboardAvoidingView, useKeyboardState } from 'react-native-keyboard-controller'

import { useAppPaddings } from '@/theme/utils'
import { UiPage } from '@/ui/UiPage'

// Under the buttons, to the keyboard or the tab bar.
const BUTTON_GAP = 12
// Between a focused field and the keyboard, for the buttons that hold still over it.
const FIELD_CLEARANCE = 96

type Props = {
  children: ReactNode
  /** The page's buttons, the main one first; they hold still while the page scrolls. */
  actions: ReactNode
  /** What the main action ran into, over the buttons: seen wherever the page is scrolled to. */
  notice?: ReactNode
  /** The page has fields besides one at its top: a focused one scrolls clear of the keyboard. */
  hasFields?: boolean
  onRefresh?: () => Promise<unknown>
  /** Lays out the content, such as its gap. */
  className?: string
}

/** A step of a move of money: what it is about scrolls, its buttons stay at the bottom. */
export function ActionPage({
  children,
  actions,
  notice,
  hasFields = false,
  onRefresh,
  className,
}: Props) {
  const appPaddings = useAppPaddings()
  const isKeyboardVisible = useKeyboardState(state => state.isVisible)

  return (
    <KeyboardAvoidingView behavior='padding' style={{ flex: 1 }}>
      <UiPage
        className={className}
        isKeyboardAware={hasFields}
        keyboardBottomOffset={FIELD_CLEARANCE}
        onRefresh={onRefresh}
      >
        {children}
      </UiPage>
      <View
        className='bg-background gap-2.5 pt-2'
        style={{
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
          // The bottom inset holds the tab bar, which the keyboard covers.
          paddingBottom: (isKeyboardVisible ? 0 : appPaddings.bottom) + BUTTON_GAP,
        }}
      >
        {notice}
        {actions}
      </View>
    </KeyboardAvoidingView>
  )
}
