import { ListGroup } from 'heroui-native'
import type { PropsWithChildren } from 'react'

type Props = PropsWithChildren<{
  label: string
  /** Plain text; `children` render instead, for anything richer. */
  value?: string
}>

/** One labelled fact on a details page or sheet, inside a `ListGroup`. */
export function DetailRow({ label, value, children }: Props) {
  return (
    <ListGroup.Item>
      <ListGroup.ItemContent>
        <ListGroup.ItemDescription>{label}</ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      <ListGroup.ItemSuffix className='max-w-2/3'>
        {value !== undefined && (
          <ListGroup.ItemTitle numberOfLines={1}>{value}</ListGroup.ItemTitle>
        )}
        {children}
      </ListGroup.ItemSuffix>
    </ListGroup.Item>
  )
}
