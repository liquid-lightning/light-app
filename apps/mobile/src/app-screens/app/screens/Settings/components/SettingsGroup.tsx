import { Description, ListGroup } from 'heroui-native'
import { ReactNode } from 'react'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

type SettingsGroupProps = {
  title: string
  /** Shown beside the title, such as the group's "Add" action. */
  action?: ReactNode
  /** Helper text between the title and the rows. */
  description?: string
  /** `ListGroup` rows, separated by `Separator`s. */
  children: ReactNode
}

/** A titled list of settings rows. */
export function SettingsGroup({ title, action, description, children }: SettingsGroupProps) {
  return (
    <View className='mb-6'>
      <View className='mb-3 flex-row items-center justify-between gap-3'>
        <UiText variant='overline2' className='text-muted tracking-widest uppercase'>
          {title}
        </UiText>
        {action}
      </View>
      {description !== undefined && <Description className='mb-3'>{description}</Description>}
      <ListGroup>{children}</ListGroup>
    </View>
  )
}
