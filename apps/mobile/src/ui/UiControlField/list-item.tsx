import { ControlField } from 'heroui-native'
import type { ComponentProps } from 'react'

import { cn } from '@/theme/utils'

/** A `ControlField` laid out as a `ListGroup` row, lined up with the list's items. */
export default function UiControlFieldListItem({
  className,
  ...rest
}: ComponentProps<typeof ControlField>) {
  return <ControlField {...rest} className={cn('p-4', className)} />
}
