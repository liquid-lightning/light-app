import { BlurView } from 'expo-blur'
import type { PropsWithChildren } from 'react'
import { Platform, type StyleProp, type ViewStyle } from 'react-native'

import { cn } from '@/theme/utils'

type UiBlurCardProps = PropsWithChildren<{
  style?: StyleProp<ViewStyle>
  intensity?: number
  className?: string
}>

export function UiBlurCard({ children, style, intensity = 40, className }: UiBlurCardProps) {
  return (
    <BlurView
      intensity={Platform.OS === 'ios' ? intensity : 0}
      tint='systemChromeMaterialDark'
      className={cn('overflow-hidden rounded-3xl', className)}
      style={[
        { backgroundColor: Platform.OS === 'ios' ? 'transparent' : 'rgba(255,255,255,0.06)' },
        style,
      ]}
    >
      {children}
    </BlurView>
  )
}
