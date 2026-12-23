import type { ReactNode } from 'react'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

type Props = {
  title: string
  /** Shown beside the title, such as the group's "Add" action. */
  action?: ReactNode
}

/** A grouped list's title line, over rows grouped in place or by the content below it. */
export default function UiListGroupSectionTitle({ title, action }: Props) {
  return (
    <View className='mb-3 flex-row items-center justify-between gap-3'>
      <UiText variant='overline2' className='text-muted tracking-widest uppercase'>
        {title}
      </UiText>
      {action}
    </View>
  )
}
