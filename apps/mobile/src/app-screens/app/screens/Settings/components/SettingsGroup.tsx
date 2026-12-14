import { ReactNode } from 'react'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

type SettingsGroupProps = {
  title: string
  /** Shown beside the title, such as the group's "Add" action. */
  action?: ReactNode
  children: ReactNode
}

export function SettingsGroup({ title, action, children }: SettingsGroupProps) {
  return (
    <View className='mb-6'>
      <View className='mb-3 flex-row items-center justify-between gap-3'>
        <UiText variant='overline2' className='text-muted tracking-widest uppercase'>
          {title}
        </UiText>
        {action}
      </View>
      <View className='bg-surface/80 overflow-hidden rounded-2xl'>{children}</View>
    </View>
  )
}
