import { Description, ListGroup } from 'heroui-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import UiListGroupSectionTitle from '@/ui/UiListGroup/section-title'

type Props = {
  title: string
  /** Shown beside the title, such as the group's "Add" action. */
  action?: ReactNode
  /** Helper text between the title and the rows. */
  description?: string
  /** `ListGroup` rows, separated by `Separator`s. */
  children: ReactNode
}

/** A titled, grouped list of rows; the parent spaces it from its siblings. */
export default function UiListGroupSection({ title, action, description, children }: Props) {
  return (
    <View>
      <UiListGroupSectionTitle title={title} action={action} />
      {description !== undefined && <Description className='mb-3'>{description}</Description>}
      <ListGroup>{children}</ListGroup>
    </View>
  )
}
