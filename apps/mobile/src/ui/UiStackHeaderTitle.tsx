import type { ReactNode } from 'react'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

type Props = {
  /** The screen's title, as the navigator passes it. */
  children: string
  /** What the title is of, under it: "Account 1 · Liquid". */
  subtitle?: string
  /** Before the title, such as an avatar. */
  leading?: ReactNode
}

/**
 * A stack header's title drawn with the app's text and theme, so it follows
 * the active theme like every other text instead of the native default.
 * Pass it as the stack's `headerTitle` screen option.
 */
export function UiStackHeaderTitle({ children, subtitle, leading }: Props) {
  return (
    <View className='max-w-64 flex-row items-center gap-2'>
      {leading}
      <View className='shrink items-center'>
        <UiText variant='title-medium' numberOfLines={1}>
          {children}
        </UiText>
        {subtitle !== undefined && (
          <UiText variant='body-small' className='text-muted' numberOfLines={1}>
            {subtitle}
          </UiText>
        )}
      </View>
    </View>
  )
}
