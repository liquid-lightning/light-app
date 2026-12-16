import { type PropsWithChildren, type ReactNode, useState } from 'react'
import { RefreshControl, ScrollView, type ScrollViewProps, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'

import { cn, useAppPaddings } from '@/theme/utils'

type Props = PropsWithChildren<
  Omit<ScrollViewProps, 'children'> & {
    /** Keeps the focused field and the footer above the keyboard; for pages with fields. */
    isKeyboardAware?: boolean
    /** The page's actions, right after the content. */
    footer?: ReactNode
    /** Places the footer, such as pinning it to the bottom of a growing page. */
    footerClassName?: string
    /** Lays out the content, such as its gap; `gap-6` unless set. */
    className?: string
    /** Centres the content in the page, for a page that is one state: empty, failed. */
    isCentered?: boolean
    /**
     * Pull to refresh reads the page's data again; only a pull spins, not
     * background reads. A page that tracks its own refresh passes `refreshControl`.
     */
    onRefresh?: () => Promise<unknown>
  }
>

/**
 * A scrolling page inset by the app's paddings: the content, then the footer.
 * The system insets the content by the header, the safe area and the tab bar,
 * outside the content: content stretched to the screen's height would overflow
 * it by those insets, so the footer follows the content rather than the
 * screen's bottom.
 */
export function UiPage({
  isKeyboardAware = false,
  footer,
  footerClassName,
  className,
  isCentered = false,
  onRefresh,
  contentContainerStyle,
  children,
  ...rest
}: Props) {
  const appPaddings = useAppPaddings()
  const [isRefreshing, setIsRefreshing] = useState(false)

  const refresh = () => {
    if (!onRefresh) return

    setIsRefreshing(true)
    void onRefresh().finally(() => setIsRefreshing(false))
  }

  const scrollProps: ScrollViewProps = {
    keyboardShouldPersistTaps: 'handled',
    contentInsetAdjustmentBehavior: 'automatic',
    ...rest,
    style: { flex: 1 },
    contentContainerStyle: [
      {
        flexGrow: isCentered ? 1 : undefined,
        paddingTop: 16,
        paddingBottom: 16,
        paddingLeft: appPaddings.left,
        paddingRight: appPaddings.right,
      },
      contentContainerStyle,
    ],
    ...(onRefresh && {
      refreshControl: <RefreshControl refreshing={isRefreshing} onRefresh={refresh} />,
    }),
  }

  const content = (
    <View className={cn('gap-6', isCentered && 'grow justify-center', className)}>
      {children}
      {footer !== undefined && <View className={cn('gap-3', footerClassName)}>{footer}</View>}
    </View>
  )

  return (
    <View className='bg-background flex-1'>
      {(() => {
        if (isKeyboardAware) {
          return (
            <KeyboardAwareScrollView bottomOffset={24} {...scrollProps}>
              {content}
            </KeyboardAwareScrollView>
          )
        }

        return <ScrollView {...scrollProps}>{content}</ScrollView>
      })()}
    </View>
  )
}
