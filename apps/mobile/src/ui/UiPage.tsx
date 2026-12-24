import { type PropsWithChildren, type ReactNode, useState } from 'react'
import { RefreshControl, ScrollView, type ScrollViewProps, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'

import { cn, useAppPaddings } from '@/theme/utils'

type ScrollingProps = PropsWithChildren<
  Omit<ScrollViewProps, 'children'> & {
    isCentered?: false
    /** Keeps the focused field and the footer above the keyboard; for pages with fields. */
    isKeyboardAware?: boolean
    /** Space between the focused field and the keyboard, such as for actions pinned above it; 24 unless set. */
    keyboardBottomOffset?: number
    /** The page's actions, right after the content; none when null or false. */
    footer?: ReactNode
    /** Places the footer, such as pinning it to the bottom of a growing page. */
    footerClassName?: string
    /** Lays out the content, such as its gap; `gap-6` unless set. */
    className?: string
    /**
     * Pull to refresh reads the page's data again; only a pull spins, not
     * background reads. A page that tracks its own refresh passes `refreshControl`.
     */
    onRefresh?: () => Promise<unknown>
  }
>

type CenteredProps = PropsWithChildren<{
  /** Centres the content in the page, for a page that is one state: empty, failed. */
  isCentered: true
  /** Lays out the content, such as its gap; `gap-6` unless set. */
  className?: string
}>

type Props = ScrollingProps | CenteredProps

/**
 * A page inset by the app's paddings: a scrolling one, the content then the
 * footer, or one state centred in the screen (`isCentered`).
 */
export function UiPage(props: Props) {
  if (props.isCentered) return <CenteredPage {...props} />

  return <ScrollingPage {...props} />
}

/**
 * The system insets a scrolling page by the header, the safe area and the tab
 * bar, outside the content: content stretched to the screen's height would
 * overflow it by those insets and scroll. So a centred state does not scroll,
 * and a scrolling page's footer follows the content rather than the screen's
 * bottom.
 */
function CenteredPage({ className, children }: CenteredProps) {
  const appPaddings = useAppPaddings()

  return (
    <View
      className={cn('bg-background flex-1 justify-center gap-6', className)}
      style={{ paddingLeft: appPaddings.left, paddingRight: appPaddings.right }}
    >
      {children}
    </View>
  )
}

function ScrollingPage({
  isKeyboardAware = false,
  keyboardBottomOffset = 24,
  footer,
  footerClassName,
  className,
  onRefresh,
  contentContainerStyle,
  children,
  ...rest
}: ScrollingProps) {
  const appPaddings = useAppPaddings()
  const [isRefreshing, setIsRefreshing] = useState(false)
  const hasFooter = footer !== undefined && footer !== null && footer !== false

  const refresh = () => {
    if (!onRefresh) return

    setIsRefreshing(true)
    void onRefresh().finally(() => setIsRefreshing(false))
  }

  const scrollProps: ScrollViewProps = {
    keyboardShouldPersistTaps: 'handled',
    // iOS leaves a page that cannot scroll under the header unless told to inset it.
    contentInsetAdjustmentBehavior: rest.scrollEnabled === false ? 'always' : 'automatic',
    ...rest,
    style: { flex: 1 },
    contentContainerStyle: [
      {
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
    <View className={cn('gap-6', className)}>
      {children}
      {hasFooter && <View className={cn('gap-3', footerClassName)}>{footer}</View>}
    </View>
  )

  return (
    <View className='bg-background flex-1'>
      {(() => {
        if (isKeyboardAware) {
          return (
            <KeyboardAwareScrollView bottomOffset={keyboardBottomOffset} {...scrollProps}>
              {content}
            </KeyboardAwareScrollView>
          )
        }

        return <ScrollView {...scrollProps}>{content}</ScrollView>
      })()}
    </View>
  )
}
