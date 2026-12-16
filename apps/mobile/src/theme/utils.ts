// import { useBottomTabBarHeight } from 'expo-router/js-tabs'
import { Platform } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { extendTailwindMerge } from 'tailwind-merge'
import { cx } from 'tailwind-variants'

const twMerge = extendTailwindMerge({})

export function cn(...inputs: Parameters<typeof cx>) {
  return twMerge(cx(...inputs))
}

export const useAppPaddings = () => {
  const insets = useSafeAreaInsets()

  return {
    top: insets.top,
    right: 16,
    bottom: insets.bottom,
    left: 16,
  }
}

export const useBottomBarOffset = () => {
  // FIXME: rollback when native bottom tabs is stable
  const bottomBarHeight = 0 // useBottomTabBarHeight()

  const insets = useSafeAreaInsets()

  const barPaddingTop = Platform.OS === 'ios' ? 8 : 16

  return bottomBarHeight + insets.bottom + barPaddingTop
}
