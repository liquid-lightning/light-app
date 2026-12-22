import { BottomSheet } from 'heroui-native'
import type { PropsWithChildren } from 'react'

/**
 * A story's `overlay` for a sheet its page opens from a tap: the same `BottomSheet`, presented
 * once it mounts, with the sheet's content as its children.
 */
export function PresentedSheet({ children }: PropsWithChildren) {
  return <BottomSheet initialDetentIndex={0}>{children}</BottomSheet>
}
