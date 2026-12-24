import { BottomSheet, type BottomSheetRef } from 'heroui-native'
import { type ComponentProps, type PropsWithChildren, useEffect, useRef, useState } from 'react'

import UiBottomSheetTitle from '@/ui/UiBottomSheet/title'

type Props = PropsWithChildren<{
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  title: string
  /** Work under way in it: a swipe does not leave it halfway. */
  isBusy?: boolean
  /** Once it is all the way up, such as to focus a field. */
  onDidPresent?: () => void
  /** The scroll view inside, which the sheet's drag gives way to. */
  scrollableRef?: ComponentProps<typeof BottomSheet>['scrollableRef']
}>

/**
 * A titled sheet its page opens and closes with `isOpen`. Its content mounts for each opening, so
 * a form in it starts fresh, and stays until the sheet is down.
 */
export default function UiBottomSheetControlled({
  isOpen,
  onOpenChange,
  title,
  isBusy = false,
  onDidPresent,
  scrollableRef,
  children,
}: Props) {
  const sheetRef = useRef<BottomSheetRef>(null)
  const [isMounted, setIsMounted] = useState(isOpen)

  // Opening mounts the sheet, which presents itself; closing waits for its dismissal.
  if (isOpen && !isMounted) setIsMounted(true)

  // The native sheet closes only through its ref.
  useEffect(() => {
    if (isMounted && !isOpen) sheetRef.current?.dismiss().catch(() => {})
  }, [isMounted, isOpen])

  if (!isMounted) return null

  return (
    <BottomSheet
      ref={sheetRef}
      initialDetentIndex={0}
      dismissible={!isBusy}
      // Android's back goes on to the page under a sheet it cannot dismiss, unless kept here.
      onBackPress={() => isBusy || undefined}
      scrollableRef={scrollableRef}
      onDidPresent={onDidPresent}
      onDidDismiss={() => {
        setIsMounted(false)
        onOpenChange(false)
      }}
    >
      <BottomSheet.Content>
        <BottomSheet.Body className='readable-column gap-5'>
          <UiBottomSheetTitle>{title}</UiBottomSheetTitle>
          {children}
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  )
}
