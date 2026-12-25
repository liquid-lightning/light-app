import { BottomSheet, type BottomSheetRef } from 'heroui-native'
import {
  type ComponentProps,
  createContext,
  type PropsWithChildren,
  useContext,
  useRef,
} from 'react'

type LeaveSheets = (goOn: () => void) => void

const LeaveSheetsContext = createContext<LeaveSheets | null>(null)

/** Closes every sheet of the total, then goes on to where the person is headed. */
export function useLeaveSheets() {
  const leave = useContext(LeaveSheetsContext)

  if (!leave) throw new Error('useLeaveSheets reads the sheet it is in: render it in a TotalSheet')

  return leave
}

type Props = PropsWithChildren<{
  /** Mounting it presents it; the caller unmounts it once it is down. */
  onClosed: () => void
  /** The list inside, which the sheet's drag gives way to. */
  scrollableRef?: ComponentProps<typeof BottomSheet>['scrollableRef']
}>

/** A sheet that tells what the total is made of; one opens over another. */
export function TotalSheet({ onClosed, scrollableRef, children }: Props) {
  const leaveOuter = useContext(LeaveSheetsContext)
  const sheetRef = useRef<BottomSheetRef>(null)

  const leave: LeaveSheets = goOn => {
    // The lowest sheet takes those over it down with it.
    if (leaveOuter) {
      leaveOuter(goOn)

      return
    }

    void sheetRef.current?.dismiss().catch(() => {})
    goOn()
  }

  return (
    <BottomSheet
      ref={sheetRef}
      initialDetentIndex={0}
      scrollableRef={scrollableRef}
      onDidDismiss={onClosed}
    >
      <BottomSheet.Content>
        <BottomSheet.Body>
          <LeaveSheetsContext value={leave}>{children}</LeaveSheetsContext>
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  )
}
