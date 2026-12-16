import { BlurView } from 'expo-blur'
import type { ViewProps } from 'react-native'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useAppPaddings, useBottomBarOffset } from '@/theme/utils'

function UiPageContainer({
  isBlurredBottom,
  children,
  ...rest
}: { isBlurredBottom?: boolean } & ViewProps) {
  return (
    <View
      {...rest}
      style={[
        rest.style,
        {
          flex: 1,
        },
      ]}
    >
      {children}

      {isBlurredBottom && <UiPageContainerBottomBlocker blurred />}
    </View>
  )
}

function UiPageContent({ children, style, ...rest }: ViewProps) {
  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()
  const offset = useBottomBarOffset()

  const paddingTop = insets.top
  const paddingBottom = offset

  const paddingLeft = appPaddings.left
  const paddingRight = appPaddings.right

  return (
    <View
      {...rest}
      style={[
        {
          flex: 1,
          paddingTop,
          paddingBottom,
          paddingLeft,
          paddingRight,
        },
        style,
      ]}
    >
      {children}
    </View>
  )
}

function UiPageContainerBottomBlocker({
  blurred,
  style,
  ...rest
}: { blurred?: boolean } & Omit<ViewProps, 'children'>) {
  const offset = useBottomBarOffset()

  const rootStyle = [{ height: offset, width: '100%' }, style] as ViewProps['style']

  if (blurred) {
    return (
      <View className='absolute bottom-0 w-full bg-transparent' style={rootStyle}>
        <BlurView blurMethod='dimezisBlurView' intensity={12} className='size-full' />
      </View>
    )
  }

  return <View {...rest} style={rootStyle} />
}

export { UiPageContainer, UiPageContent }
