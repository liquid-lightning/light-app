import { ReactNode } from 'react'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

type SettingsGroupProps = {
  title: string
  children: ReactNode
}

export function SettingsGroup({ title, children }: SettingsGroupProps) {
  return (
    <View className='mb-6'>
      <UiText variant='overline2' className='text-muted mb-3 tracking-widest uppercase'>
        {title}
      </UiText>
      <View className='bg-surface/80 overflow-hidden rounded-2xl'>{children}</View>
    </View>
  )
}
