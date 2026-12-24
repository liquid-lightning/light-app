import { ListGroup, Separator } from 'heroui-native'
import { Children, type ComponentProps, Fragment, type ReactNode } from 'react'

type Props = Pick<ComponentProps<typeof ListGroup>, 'variant'> & {
  /** `DetailRow`s and the like; those left out (null, false) take no place. */
  children: ReactNode
}

/** A card of labelled facts with a hairline between them; nothing when there are none. */
export function DetailList({ variant, children }: Props) {
  const rows = Children.toArray(children)

  if (rows.length === 0) return null

  return (
    <ListGroup variant={variant}>
      {rows.map((row, index) => (
        <Fragment key={index}>
          {index > 0 && <Separator />}
          {row}
        </Fragment>
      ))}
    </ListGroup>
  )
}
