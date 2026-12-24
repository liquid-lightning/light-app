import { BottomSheet } from 'heroui-native'

/** A sheet's title in the display face, as a question or a task heads its own page. */
export default function UiBottomSheetTitle({ children }: { children: string }) {
  return (
    <BottomSheet.Title className='font-display text-[28px] leading-[34px] tracking-[-0.7px]'>
      {children}
    </BottomSheet.Title>
  )
}
